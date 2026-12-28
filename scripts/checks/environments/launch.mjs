import { mkdirSync, readFileSync, realpathSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { setTimeout as delay } from "node:timers/promises";
import { acquireLease, inheritedLease, releaseLease, updateLease } from "./pool.mjs";
import { LEASE_ENV, POOL_ROOT, UNIT_WORKERS, WORKER_ENV, failure, groupAlive } from "./system.mjs";

const WORKER = fileURLToPath(new URL("./worker.mjs", import.meta.url));
const CLEANUP_WAIT_MS = 2000;

export function parseCheckArguments(argv) {
  const options = { unit: false, noWait: false };
  const remaining = [...argv];
  while (remaining[0]?.startsWith("--")) {
    const option = remaining.shift();
    if (option === "--unit") {
      options.unit = true;
    } else if (option === "--no-wait") {
      options.noWait = true;
    } else if (option === "--wait-seconds") {
      options.waitMs = Number(remaining.shift()) * 1000;
      if (!Number.isFinite(options.waitMs) || options.waitMs <= 0) {
        throw failure({ message: "--wait-seconds needs a positive number", code: 2 });
      }
    } else {
      throw failure({ message: `Unknown check option: ${option}`, code: 2 });
    }
  }
  const [seconds, command, ...args] = remaining;
  const timeoutMs = Number(seconds) * 1000;
  if (!command || !Number.isFinite(timeoutMs) || timeoutMs <= 0 || (options.unit && (command !== "vitest" || args[0] !== "run"))) {
    throw failure({ message: "Usage: node scripts/checks/run.mjs [--unit] [--no-wait] [--wait-seconds N] <timeout-seconds> <command> [args...]\n--unit requires vitest run; other commands reserve both slots in the original workspace.", code: 2 });
  }
  return { ...options, command, args, timeoutMs };
}

/** Compose machine admission with native process supervision and owned state cleanup. */
export async function runPooledCheck({ command, args, timeoutMs, unit = false, noWait = false, waitMs, cwd = process.cwd(), env = process.env, supervise, root = POOL_ROOT, capacity, worker = WORKER }) {
  let lease;
  let directory;
  let code = 1;
  let cleanupFailed = false;
  let result = {};
  const abort = new AbortController();
  const interrupt = () => abort.abort(Object.assign(new Error("interrupted while waiting/preparing"), { code: 130, status: "cancelled" }));
  const terminate = () => abort.abort(Object.assign(new Error("terminated while waiting/preparing"), { code: 143, status: "cancelled" }));
  try {
    const inherited = inheritedLease({ env, root });
    if (inherited) {
      return await supervise({ command, args, timeoutMs, cwd, env, parentOwned: true });
    }
    process.stderr.write("[check] Scope: pass explicit files/scenarios for daily checks. Full lint/typecheck/unit/E2E/build/Fallow belongs to final integration or CI. See AGENTS.md#check-scope-and-ownership.\n");
    process.on("SIGINT", interrupt);
    process.on("SIGTERM", terminate);
    const source = realpathSync(cwd);
    lease = await acquireLease({ label: env.npm_lifecycle_event ?? command, cwd: source, unit, noWait, waitMs, signal: abort.signal, root, capacity });
    directory = join(realpathSync(root), "runs", lease.id);
    for (const path of [directory, join(directory, "cache"), join(directory, "temp")]) {
      mkdirSync(path, { recursive: true, mode: 0o700 });
    }
    abort.signal.throwIfAborted();
    const credential = JSON.stringify({ id: lease.id, token: lease.token });
    const childEnv = { ...env, [LEASE_ENV]: credential, ...(unit ? { [WORKER_ENV]: String(UNIT_WORKERS), GOMAXPROCS: String(UNIT_WORKERS), RAYON_NUM_THREADS: String(UNIT_WORKERS) } : {}) };
    await updateLease({ lease, fields: { status: "launching" } });
    abort.signal.throwIfAborted();
    code = await supervise({
      command: unit ? process.execPath : command,
      args: unit ? [worker, source, directory, ...args] : args,
      timeoutMs, cwd: source, env: childEnv, workspaceLock: !unit,
      onSpawn(pid) {
        writeFileSync(join(directory, "group.json"), JSON.stringify({ token: lease.token, group: pid }), { mode: 0o600 });
      },
      onCleanup({ failed }) {
        cleanupFailed = failed;
      },
    });
    await waitForGroupCleanup(directory);
    result = readMetadata(join(directory, "execution.json"));
    setExecutionStatus({ result, signal: abort.signal, code, unit });
  } catch (error) {
    code = typeof error.code === "number" ? error.code : 1;
    result.status = error.status ?? "preparation-failed";
    process.stderr.write(`[check-pool] ${error.message}\n`);
  } finally {
    process.off("SIGINT", interrupt);
    process.off("SIGTERM", terminate);
    if (lease) {
      code = await finishLease({ lease, result, cleanupFailed, code, root });
    }
  }
  return code;
}

async function finishLease({ lease, result, cleanupFailed, code, root }) {
  try {
    await releaseLease({ lease, result: { ...result, exitCode: code }, cleanupFailed });
    process.stderr.write(`[check-pool] ${lease.id}: released; exit ${code}; receipt ${join(root, "results", lease.id + ".json")}\n`);
  } catch (error) {
    process.stderr.write(`[check-pool] ${error.message}\n`);
    if (code === 0) {
      code = 1;
    }
  }
  return code;
}

async function waitForGroupCleanup(directory) {
  const started = Date.now();
  const group = readMetadata(join(directory, "group.json")).group;
  while (group && groupAlive(group) && Date.now() - started < CLEANUP_WAIT_MS) {
    await delay(50);
  }
}

function setExecutionStatus({ result, signal, code, unit }) {
  if (signal.aborted) {
    result.status = "cancelled";
  } else if (code === 124) {
    result.status = "timed-out";
  } else if (!unit) {
    result.status = code === 0 ? "passed" : "failed";
  }
}

function readMetadata(path) {
  try {
    return JSON.parse(readFileSync(path, "utf8"));
  } catch {
    return {};
  }
}
