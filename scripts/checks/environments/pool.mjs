import { randomUUID } from "node:crypto";
import { closeSync, existsSync, mkdirSync, openSync, readFileSync, readdirSync, renameSync, unlinkSync, writeFileSync } from "node:fs";
import { rm } from "node:fs/promises";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { HOST, LEASE_ENV, POOL_ROOT, SLOTS, failure, groupAlive, isDescendant, memoryCapacity, ownerAlive, processIdentity } from "./system.mjs";

const QUEUE_LIMIT = 32;
const POLL_MS = 200;
const REPORT_MS = 30_000;
const MUTEX_TIMEOUT_MS = 10_000;
const RECEIPT_LIMIT = 50;
const RECEIPT_AGE_MS = 7 * 24 * 60 * 60 * 1000;
const WAIT_MS = 30 * 60 * 1000;

/** User/machine FIFO. Only fixtures inject a root or capacity sampler. CLI has no capacity override. */
export async function acquireLease({ label, cwd, unit = false, noWait = false, waitMs = WAIT_MS, signal, root = POOL_ROOT, capacity = memoryCapacity, report = (line) => process.stderr.write(line + "\n"), beforeRecoveryRemove }) {
  const created = Date.now();
  const request = { id: randomUUID(), token: randomUUID(), pid: process.pid, identity: processIdentity(process.pid), host: HOST, label, cwd, slots: unit ? 1 : SLOTS, created };
  let queued = false;
  let nextReport = 0;
  try {
    for (;;) {
      signal?.throwIfAborted();
      const result = await update({ root, signal, change(state) {
        queued = enqueueRequest({ state, request, queued });
        return decideAdmission({ state, root, report, capacity, unit, request });
      } });
      if (result.recoveries) {
        for (const owner of result.recoveries) {
          await finishRecovery({ root, owner, report, beforeRemove: beforeRecoveryRemove });
        }
        continue;
      }
      if (result.lease) {
        return { ...result.lease, root };
      }
      nextReport = await waitForQueueTurn({ request, result, created, nextReport, noWait, waitMs, signal, report });
    }
  } catch (error) {
    if (queued) {
      await update({ root, change(state) {
        state.queue = state.queue.filter((item) => item.id !== request.id || item.token !== request.token);
      } });
    }
    throw signal?.aborted ? signal.reason : error;
  }
}

async function waitForQueueTurn({ request, result, created, nextReport, noWait, waitMs, signal, report }) {
  const waited = Date.now() - created;
  if (Date.now() >= nextReport) {
    report(`[check-pool] ${request.id}: waiting ${Math.round(waited / 1000)}s; position ${result.position}; owners: ${result.owners.join(", ") || "none"}; ${result.resource}`);
    nextReport = Date.now() + REPORT_MS;
  }
  if (noWait || waited >= waitMs) {
    throw failure({ message: noWait ? "Busy; no check ran" : "queue-timeout; no check ran", code: 75, status: noWait ? "busy" : "queue-timeout" });
  }
  await delay(Math.min(POLL_MS, Math.max(1, waitMs - waited)), undefined, { signal });
  return nextReport;
}

function enqueueRequest({ state, request, queued }) {
  state.queue = state.queue.filter(ownerAlive);
  if (!queued) {
    if (state.queue.length >= QUEUE_LIMIT) {
      throw failure({ message: "queue-full; no check ran", code: 75, status: "queue-full" });
    }
    state.queue.push(request);
    queued = true;
  }
  return queued;
}

function decideAdmission({ state, root, report, capacity, unit, request }) {
  const recoveries = recover({ state, root, report });
  if (recoveries.length > 0) {
    return { recoveries };
  }
  const budget = capacity();
  const used = state.active.reduce((sum, owner) => sum + owner.slots, 0);
  const fits = used === 0 || (unit && used + request.slots <= Math.min(SLOTS, budget.slots));
  if (state.queue[0]?.id === request.id && used + request.slots <= SLOTS && fits) {
    state.queue.shift();
    const lease = { ...request, admitted: Date.now(), resource: budget, status: "preparing" };
    state.active.push(lease);
    return { lease };
  }
  return { position: state.queue.findIndex((item) => item.id === request.id) + 1, owners: state.active.map((owner) => `${owner.label} PID ${owner.pid} ${owner.status}`), resource: budget.reason };
}

export async function updateLease({ lease, fields }) {
  await update({ root: lease.root, change(state) {
    Object.assign(owned({ state, lease }), fields);
  } });
}

export async function releaseLease({ lease, result, cleanupFailed = false, beforeRemove }) {
  const started = Date.now();
  const owner = await update({ root: lease.root, change(state) {
    const owner = owned({ state, lease });
    const group = ownedGroup({ owner, root: lease.root });
    owner.cleanupError = group && groupAlive(group) ? "owned process group still alive" : cleanupFailed ? "supervisor reported process cleanup failure" : undefined;
    owner.cleanupReady = !owner.cleanupError;
    owner.status = "cleaning";
    return { ...owner };
  } });
  let cleanupError = owner.cleanupError;
  if (!cleanupError) {
    try {
      await removeRun({ root: lease.root, owner, beforeRemove });
    } catch (error) {
      cleanupError = error.message;
    }
  }
  const receipt = { ...result, id: lease.id, owner: { pid: owner.pid, identity: owner.identity, host: owner.host }, label: owner.label, slots: owner.slots, cwd: owner.cwd, resource: owner.resource, waitedMs: owner.admitted - owner.created, finished: Date.now(), cleanupMs: Date.now() - started, cleanup: cleanupError ?? "released", ...(cleanupError ? { status: "cleanup-failed", exitCode: result.exitCode === 0 ? 1 : result.exitCode } : {}) };
  try {
    writeReceipt({ root: lease.root, receipt });
  } catch (error) {
    cleanupError ??= `receipt write failed: ${error.message}`;
  }
  await update({ root: lease.root, change(state) {
    const current = owned({ state, lease });
    if (cleanupError) {
      current.status = "quarantined";
      current.cleanupError = cleanupError;
    } else {
      state.active = state.active.filter((item) => item.id !== lease.id);
    }
  } });
  if (cleanupError) {
    throw failure({ message: `Cleanup failed; lease ${lease.id} quarantined: ${cleanupError}`, code: result.exitCode === 0 ? 1 : result.exitCode });
  }
}

export function inheritedLease({ env = process.env, root = POOL_ROOT } = {}) {
  if (!env[LEASE_ENV]) {
    return null;
  }
  try {
    const credential = JSON.parse(env[LEASE_ENV]);
    const state = JSON.parse(readFileSync(join(root, "state.json"), "utf8"));
    const lease = state.active.find((item) => item.id === credential.id && item.token === credential.token);
    if (lease && !["quarantined", "cleaning", "recovering"].includes(lease.status) && ownerAlive(lease) && isDescendant(lease.pid)) {
      return { ...lease, root };
    }
  } catch {
    // Invalid inherited metadata cannot grant resources or bypass the queue.
  }
  throw failure({ message: "Invalid inherited pool lease; refusing nested admission", code: 75, status: "invalid-lease" });
}

function owned({ state, lease }) {
  const owner = state.active.find((item) => item.id === lease.id && item.token === lease.token && item.pid === process.pid);
  if (!owner) {
    throw failure({ message: "Lease ownership changed; refusing cleanup" });
  }
  return owner;
}

function recover({ state, root, report }) {
  const recoveries = [];
  for (const owner of state.active) {
    if (ownerAlive(owner) || (owner.recovery && ownerAlive(owner.recovery))) {
      continue;
    }
    const group = ownedGroup({ owner, root });
    if ((group && groupAlive(group)) || (!group && ["launching", "quarantined", "cleaning"].includes(owner.status) && !owner.cleanupReady)) {
      owner.status = "quarantined";
      report(`[check-pool] ${owner.id}: dead owner with surviving or unconfirmed process group; quarantined`);
      continue;
    }
    owner.recovery = { pid: process.pid, identity: processIdentity(process.pid), host: HOST, token: randomUUID() };
    owner.status = "recovering";
    owner.cleanupReady = true;
    recoveries.push({ ...owner });
  }
  return recoveries;
}

async function finishRecovery({ root, owner, report, beforeRemove }) {
  let cleanupError;
  const started = Date.now();
  try {
    await removeRun({ root, owner, beforeRemove });
    writeReceipt({ root, receipt: { id: owner.id, label: owner.label, status: "owner-died", finished: Date.now(), cleanupMs: Date.now() - started, cleanup: "released" } });
  } catch (error) {
    cleanupError = error.message;
  }
  await update({ root, change(state) {
    const current = state.active.find((item) => item.id === owner.id && item.token === owner.token && item.recovery?.token === owner.recovery.token);
    if (!current) {
      throw failure({ message: "Recovery ownership changed; refusing release" });
    }
    if (cleanupError) {
      current.status = "quarantined";
      current.cleanupError = cleanupError;
      report(`[check-pool] ${owner.id}: recovery cleanup failed; quarantined: ${cleanupError}`);
    } else {
      state.active = state.active.filter((item) => item.id !== owner.id);
    }
  } });
}

async function removeRun({ root, owner, beforeRemove }) {
  await beforeRemove?.({ id: owner.id });
  await rm(join(root, "runs", owner.id), { recursive: true, force: true, maxRetries: 2, retryDelay: 100 });
}

function ownedGroup({ owner, root }) {
  try {
    const record = JSON.parse(readFileSync(join(root, "runs", owner.id, "group.json"), "utf8"));
    return record.token === owner.token && Number.isSafeInteger(record.group) && record.group > 0 ? record.group : null;
  } catch {
    return null;
  }
}

async function update({ root, change, signal }) {
  mkdirSync(root, { recursive: true, mode: 0o700 });
  const path = join(root, "mutex");
  const started = Date.now();
  let fd;
  for (;;) {
    signal?.throwIfAborted();
    try {
      fd = openSync(path, "wx", 0o600);
      writeFileSync(fd, JSON.stringify({ pid: process.pid, identity: processIdentity(process.pid), host: HOST }));
      break;
    } catch (error) {
      if (error.code !== "EEXIST") {
        throw error;
      }
      reclaimMutex(path);
      if (Date.now() - started >= MUTEX_TIMEOUT_MS) {
        throw failure({ message: `Pool mutex unavailable at ${path}; inspect owner before recovery`, code: 75 });
      }
      await delay(50, undefined, { signal });
    }
  }
  try {
    const statePath = join(root, "state.json");
    const state = existsSync(statePath) ? JSON.parse(readFileSync(statePath, "utf8")) : { queue: [], active: [] };
    let value;
    try {
      value = change(state);
    } finally {
      const temporary = join(root, `state-${process.pid}.tmp`);
      writeFileSync(temporary, JSON.stringify(state), { mode: 0o600 });
      renameSync(temporary, statePath);
    }
    return value;
  } finally {
    closeSync(fd);
    unlinkSync(path);
  }
}

function reclaimMutex(path) {
  let fd;
  try {
    fd = openSync(path + ".reclaim", "wx", 0o600);
    const owner = JSON.parse(readFileSync(path, "utf8"));
    if (!ownerAlive(owner)) {
      unlinkSync(path);
    }
  } catch (error) {
    if (!["EEXIST", "ENOENT"].includes(error.code) && !(error instanceof SyntaxError)) {
      throw error;
    }
  } finally {
    if (fd !== undefined) {
      closeSync(fd);
      unlinkSync(path + ".reclaim");
    }
  }
}

function writeReceipt({ root, receipt }) {
  const directory = join(root, "results");
  mkdirSync(directory, { recursive: true, mode: 0o700 });
  const temporary = join(directory, receipt.id + ".json.tmp");
  writeFileSync(temporary, JSON.stringify(receipt, null, 2) + "\n", { mode: 0o600 });
  renameSync(temporary, join(directory, receipt.id + ".json"));
  const receipts = readdirSync(directory).filter((name) => name.endsWith(".json")).flatMap((name) => {
    try {
      return [{ name, finished: JSON.parse(readFileSync(join(directory, name), "utf8")).finished }];
    } catch (error) {
      if (error.code === "ENOENT") {
        return [];
      }
      throw error;
    }
  }).sort((a, b) => b.finished - a.finished);
  for (const [index, item] of receipts.entries()) {
    if (index >= RECEIPT_LIMIT || Date.now() - item.finished > RECEIPT_AGE_MS) {
      try {
        unlinkSync(join(directory, item.name));
      } catch (error) {
        if (error.code !== "ENOENT") {
          throw error;
        }
      }
    }
  }
}
