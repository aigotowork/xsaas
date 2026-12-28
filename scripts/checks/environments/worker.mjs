import { spawn } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { availableParallelism } from "node:os";
import { delimiter, join } from "node:path";
import { pathToFileURL } from "node:url";
import { CACHE_ENV, UNIT_WORKERS, WORKER_ENV, failure } from "./system.mjs";

export function boundedUnitArguments(args) {
  const forwarded = [];
  let max = UNIT_WORKERS;
  let min;
  let positional = [];
  for (let index = 0; index < args.length; index++) {
    if (args[index] === "--") {
      positional = args.slice(index);
      break;
    }
    // The bundle loader writes node_modules/.vite-temp in the shared worktree.
    if (/^--configLoader(?:=|$)/.test(args[index])) {
      if (args[index] === "--configLoader") {
        index++;
      }
      continue;
    }
    const match = /^--(maxWorkers|minWorkers|max-workers|min-workers)(?:=(.*))?$/.exec(args[index]);
    if (!match) {
      forwarded.push(args[index]);
      continue;
    }
    const value = match[2] ?? args[++index];
    const number = parseWorkerLimit(value);
    if (match[1].startsWith("max")) {
      max = Math.min(UNIT_WORKERS, number);
    } else {
      min = Math.min(UNIT_WORKERS, number);
    }
  }
  return [...forwarded, "--configLoader=runner", `--maxWorkers=${max}`, ...(min === undefined ? [] : [`--minWorkers=${Math.min(min, max)}`]), ...positional];
}

function parseWorkerLimit(value) {
  const percentage = /^(\d+(?:\.\d+)?)%$/.exec(value ?? "");
  const number = percentage ? Math.max(1, Math.floor(availableParallelism() * Number(percentage[1]) / 100)) : Number(value);
  if (!Number.isSafeInteger(number) || number < 1 || (percentage && Number(percentage[1]) <= 0)) {
    throw failure({ message: `Invalid native worker limit: ${value}`, code: 2 });
  }
  return number;
}

/** Read the existing worktree/dependencies; own only per-run cache, temp and metadata. */
async function runUnitEnvironment({ source, directory, args, env = process.env }) {
  const metadataPath = join(directory, "execution.json");
  const metadata = { status: "preparation-failed", source };
  try {
    const cache = join(directory, "cache");
    const temp = join(directory, "temp");
    for (const path of [cache, temp]) {
      mkdirSync(path, { recursive: true, mode: 0o700 });
    }
    const unitEnv = { ...env, PATH: [join(source, "node_modules", ".bin"), env.PATH ?? ""].join(delimiter), PWD: source, INIT_CWD: source, npm_config_local_prefix: source, [WORKER_ENV]: String(UNIT_WORKERS), GOMAXPROCS: String(UNIT_WORKERS), RAYON_NUM_THREADS: String(UNIT_WORKERS), [CACHE_ENV]: join(cache, "vitest"), XDG_CACHE_HOME: cache, TMPDIR: temp, TMP: temp, TEMP: temp };
    metadata.status = "running";
    writeFileSync(metadataPath, JSON.stringify(metadata));
    process.stderr.write("[check-pool] running in existing worktree; private cache/temp; workers <= 2\n");
    const started = Date.now();
    const code = await executeUnit({ cwd: source, args, env: unitEnv });
    metadata.runMs = Date.now() - started;
    metadata.status = code === 0 ? "passed" : "failed";
    metadata.childExit = code;
    return code;
  } catch (error) {
    process.stderr.write(`[check-pool] unit failed: ${error.message}\n`);
    metadata.status = metadata.status === "running" ? "failed" : "preparation-failed";
    return typeof error.code === "number" ? error.code : 1;
  } finally {
    writeFileSync(metadataPath, JSON.stringify(metadata));
  }
}

async function executeUnit({ cwd, args, env }) {
  // Use the already installed native entry; never install or copy dependencies here.
  return executeCommand({ command: process.execPath, args: [join(cwd, "node_modules", "vitest", "vitest.mjs"), ...boundedUnitArguments(args)], cwd, env });
}

function executeCommand({ command, args, cwd, env }) {
  return new Promise((complete) => {
    const child = spawn(command, args, { cwd, env, stdio: "inherit" });
    child.once("error", (error) => {
      process.stderr.write(`[check-pool] Unable to start ${command}: ${error.message}\n`);
      complete(127);
    });
    child.once("close", (code, signal) => complete(code ?? (signal === "SIGINT" ? 130 : 1)));
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [source, directory, ...args] = process.argv.slice(2);
  process.exitCode = await runUnitEnvironment({ source, directory, args });
}
