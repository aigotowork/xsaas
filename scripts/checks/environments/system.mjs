import { spawnSync } from "node:child_process";
import { availableParallelism, freemem, homedir, hostname } from "node:os";
import { join } from "node:path";

export const POOL_ROOT = join(homedir(), ".cache", "xsaas-check-environments");
export const LEASE_ENV = "XSAAS_CHECK_LEASE";
export const WORKER_ENV = "XSAAS_CHECK_WORKERS";
export const CACHE_ENV = "XSAAS_CHECK_CACHE_DIR";
export const UNIT_WORKERS = 2;
export const SLOTS = 2;
export const HOST = hostname();
const SECOND_RUN_MEMORY = 4 * 1024 ** 3;

// An unavailable start identity is uncertainty, never evidence that an owner died.
export function processIdentity(pid) {
  const result = spawnSync("ps", ["-p", String(pid), "-o", "lstart="], { encoding: "utf8", timeout: 2000 });
  return result.status === 0 && result.stdout.trim() ? result.stdout.trim() : null;
}

function alive(pid) {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return error.code !== "ESRCH";
  }
}

export function ownerAlive(owner) {
  if (owner.host !== HOST) {
    return true;
  }
  if (!alive(owner.pid)) {
    return false;
  }
  const current = processIdentity(owner.pid);
  return !current || !owner.identity || current === owner.identity;
}

export function groupAlive(group) {
  if (!alive(-group)) {
    return false;
  }
  const members = readSignalTargetMembers(-group);
  if (members === null) {
    return true;
  }
  // Reparented zombies cannot execute; kill(0) alone also reports these as alive.
  return members.length === 0 ? alive(-group) : members.some((member) => !member.stat?.startsWith("Z"));
}

// Unavailable observations stay distinct from a successfully sampled empty target.
export function readSignalTargetMembers(target) {
  try {
    const result = spawnSync("ps", ["-eo", "pid=,ppid=,pgid=,uid=,stat="], { encoding: "utf8", timeout: 2000 });
    if (result.status !== 0) {
      return null;
    }
    return result.stdout.split("\n").map((line) => {
      const [pid, ppid, pgid, uid, stat] = line.trim().split(/\s+/);
      return { pid: Number(pid), ppid: Number(ppid), pgid: Number(pgid), uid: Number(uid), stat };
    }).filter((member) => target < 0 ? member.pgid === -target : member.pid === target);
  } catch {
    return null;
  }
}

export function isDescendant(pid) {
  let current = process.pid;
  for (let depth = 0; depth < 100 && current > 1; depth++) {
    if (current === pid) {
      return true;
    }
    const result = spawnSync("ps", ["-p", String(current), "-o", "ppid="], { encoding: "utf8", timeout: 2000 });
    current = result.status === 0 ? Number(result.stdout.trim()) : 0;
  }
  return false;
}

export function memoryCapacity() {
  if (availableParallelism() < 4) {
    return { slots: 1, reason: "fewer than four CPUs; serial admission" };
  }
  if (process.platform === "darwin") {
    const sample = spawnSync("memory_pressure", ["-Q"], { encoding: "utf8", timeout: 2000 });
    const percent = /System-wide memory free percentage:\s*(\d+)%/.exec(sample.stdout ?? "");
    if (sample.status !== 0 || !percent || Number(percent[1]) < 25) {
      return { slots: 1, reason: "memory pressure or unavailable sample; serial admission" };
    }
  }
  const bytes = typeof process.availableMemory === "function" ? process.availableMemory() : freemem();
  return { slots: bytes >= SECOND_RUN_MEMORY ? SLOTS : 1, reason: `available memory ${Math.floor(bytes / 1024 ** 2)}MiB; second run requires 4096MiB` };
}

export function failure({ message, code = 1, status = "preparation-failed" }) {
  return Object.assign(new Error(message), { code, status });
}
