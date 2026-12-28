import { spawn, spawnSync } from "node:child_process";
import { closeSync, mkdirSync, openSync, readFileSync, realpathSync, unlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { availableParallelism } from "node:os";
import { pathToFileURL } from "node:url";
import { parseCheckArguments, runPooledCheck } from "./environments/launch.mjs";
import { groupAlive, readSignalTargetMembers } from "./environments/system.mjs";

const HEARTBEAT_MS = 30_000;
const KILL_GRACE_MS = 2_000;
const OWNER_ENV = "XSAAS_CHECK_OWNER";
const MAX_COMPILER_THREADS = 4;

/** Supervise native processes; machine-leased units can omit the workspace lock. */
export async function runCheck({ command, args, timeoutMs, cwd = process.cwd(), env = process.env, heartbeatMs = HEARTBEAT_MS, graceMs = KILL_GRACE_MS, parentOwned = false, workspaceLock = true, onSpawn, onCleanup }) {
  const { root, lockPath, label, nested, ownsLock, admitted } = prepareWorkspace({ command, cwd, env, parentOwned, workspaceLock });
  if (!admitted) {
    return 75;
  }

  const started = Date.now();
  const elapsed = () => `${Math.round((Date.now() - started) / 1000)}s`;
  let child;
  let deadline;
  let heartbeat;
  let forceKill;
  let stopped;
  let stopCode;
  let cleanupFailed = false;
  let code;

  function signalChild(signal) {
    signalProcess({ child, nested, signal, graceMs, onFailure() {
      cleanupFailed = true;
    } });
  }

  function stop({ code, reason }) {
    if (stopped) {
      return;
    }
    stopped = true;
    stopCode = code;
    process.stderr.write(`[check] ${label}: ${reason} after ${elapsed()}; stopping owned processes.\n`);
    signalChild("SIGTERM");
    forceKill = setTimeout(() => signalChild("SIGKILL"), graceMs);
  }

  const onInterrupt = () => stop({ code: 130, reason: "interrupted" });
  const onTerminate = () => stop({ code: 143, reason: "terminated" });
  const onExit = () => signalChild("SIGKILL");
  if (!nested) {
    process.on("SIGINT", onInterrupt);
    process.on("SIGTERM", onTerminate);
    process.on("exit", onExit);
  }

  try {
    if (!nested) {
      process.stderr.write(`[check] ${label}: starting ${command}; deadline ${timeoutMs / 1000}s (PID ${process.pid}).\n`);
    }
    code = await new Promise((resolve) => {
      child = spawn(command, args, {
        cwd: root,
        env: {
          GOMAXPROCS: String(Math.min(MAX_COMPILER_THREADS, availableParallelism())),
          RAYON_NUM_THREADS: String(Math.min(MAX_COMPILER_THREADS, availableParallelism())),
          ...env,
          [OWNER_ENV]: nested ? env[OWNER_ENV] : ownsLock ? `${lockPath}:${process.pid}` : "",
        },
        detached: process.platform !== "win32" && !nested,
        stdio: "inherit",
      });
      child.once("error", (error) => {
        process.stderr.write(`[check] Unable to start ${command}: ${error.message}\n`);
        resolve(127);
      });
      child.once("close", (exitCode, signal) => resolve(stopCode ?? exitCode ?? (signal === "SIGINT" ? 130 : 1)));
      if (child.pid) {
        onSpawn?.(child.pid);
      }
      if (!nested) {
        deadline = setTimeout(() => stop({ code: 124, reason: "timed out" }), timeoutMs);
        heartbeat = setInterval(() => process.stderr.write(`[check] ${label}: running ${elapsed()} (PID ${child.pid}); deadline ${timeoutMs / 1000}s.\n`), heartbeatMs);
      }
    });
  } finally {
    clearTimeout(deadline);
    clearInterval(heartbeat);
    clearTimeout(forceKill);
    // A command can exit while descendants keep working; the gate owns the entire group.
    if (!nested) {
      signalChild("SIGKILL");
      process.off("SIGINT", onInterrupt);
      process.off("SIGTERM", onTerminate);
      process.off("exit", onExit);
      if (ownsLock) {
        unlinkSync(lockPath);
      }
    }
    onCleanup?.({ failed: cleanupFailed });
  }
  const result = code === 0 && cleanupFailed ? 1 : code;
  if (!nested) {
    process.stderr.write(`[check] ${label}: exit ${result} after ${elapsed()}.\n`);
  }
  return result;
}

function prepareWorkspace({ command, cwd, env, parentOwned, workspaceLock }) {
  const root = realpathSync(cwd);
  const directory = join(root, "node_modules", ".cache");
  const lockPath = join(directory, "xsaas-check.lock");
  const label = env.npm_lifecycle_event ?? command;
  const inherited = workspaceLock ? readOwner(lockPath) : undefined;
  // E2E and composite scripts invoke other gates in the same owned process group.
  const nested = parentOwned || (inherited && env[OWNER_ENV] === `${lockPath}:${inherited.pid}` && isAlive(inherited.pid));
  const ownsLock = workspaceLock && !nested;
  if (ownsLock) {
    mkdirSync(directory, { recursive: true });
  }
  if (ownsLock && !acquire({ lockPath, command: label })) {
    const owner = readOwner(lockPath);
    process.stderr.write(`[check] Busy: ${owner?.command ?? "another gate"} (PID ${owner?.pid ?? "unknown"}). Retry after it finishes; no check ran.\n`);
    return { root, lockPath, label, nested, ownsLock, admitted: false };
  }
  return { root, lockPath, label, nested, ownsLock, admitted: true };
}

function signalProcess({ child, nested, signal, graceMs, onFailure }) {
  if (!child?.pid) {
    return;
  }
  if (process.platform === "win32") {
    spawnSync("taskkill", ["/pid", String(child.pid), "/T", "/F"], { stdio: "ignore", timeout: graceMs });
    return;
  }
  const target = nested ? child.pid : -child.pid;
  // Once the leader exits, only a surviving or unconfirmed group still needs a kill.
  if (!nested && signal === "SIGKILL" && (child.exitCode !== null || child.signalCode !== null) && !groupAlive(child.pid)) {
    return;
  }
  try {
    process.kill(target, signal);
  } catch (error) {
    if (error.code !== "ESRCH") {
      onFailure();
      process.stderr.write(`[check] Cleanup failed: ${error.message}\n`);
      reportSignalFailure({ child, target, signal });
    }
  }
}

function reportSignalFailure({ child, target, signal }) {
  const observationStartedAt = new Date().toISOString();
  const members = readSignalTargetMembers(target);
  process.stderr.write(`[check] Cleanup context after failed signal: ${JSON.stringify({
    observationStartedAt,
    signal,
    target,
    supervisor: { pid: process.pid, uid: process.getuid(), euid: process.geteuid() },
    child: { pid: child.pid, exitCode: child.exitCode, signalCode: child.signalCode },
    members,
  })}\n`);
}

function acquire({ lockPath, command }) {
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const fd = openSync(lockPath, "wx");
      try {
        writeFileSync(fd, JSON.stringify({ pid: process.pid, command }));
      } finally {
        closeSync(fd);
      }
      return true;
    } catch (error) {
      if (error.code !== "EEXIST") {
        throw error;
      }
      if (!reclaimStaleOwner(lockPath)) {
        return false;
      }
    }
  }
  return false;
}

function reclaimStaleOwner(lockPath) {
  let reclaim;
  try {
    // Serialize stale-lock removal so two contenders cannot unlink a newly acquired lock.
    reclaim = openSync(`${lockPath}.reclaim`, "wx");
    const owner = readOwner(lockPath);
    if (!owner || isAlive(owner.pid)) {
      return false;
    }
    unlinkSync(lockPath);
    return true;
  } catch (error) {
    if (error.code === "EEXIST") {
      return false;
    }
    if (error.code === "ENOENT") {
      return true;
    }
    throw error;
  } finally {
    if (reclaim !== undefined) {
      closeSync(reclaim);
      unlinkSync(`${lockPath}.reclaim`);
    }
  }
}

function readOwner(lockPath) {
  try {
    const owner = JSON.parse(readFileSync(lockPath, "utf8"));
    return Number.isSafeInteger(owner.pid) && owner.pid > 0 ? owner : undefined;
  } catch {
    return undefined;
  }
}

function isAlive(pid) {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return error.code !== "ESRCH";
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    process.exitCode = await runPooledCheck({ ...parseCheckArguments(process.argv.slice(2)), supervise: runCheck });
  } catch (error) {
    process.stderr.write(error.message + "\n");
    process.exitCode = typeof error.code === "number" ? error.code : 1;
  }
}
