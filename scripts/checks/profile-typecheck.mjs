import { spawn } from "node:child_process";
import { appendFileSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { availableParallelism, loadavg, totalmem } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { summarizeTypeScriptTrace } from "../../tools/check-performance/typescript-trace.mjs";
import { checkApplication } from "./application.mjs";
import { checkStage } from "./stages.mjs";

const { values } = parseArgs({ options: {
  trace: { type: "boolean", default: false },
  force: { type: "boolean", default: false },
  project: { type: "string" },
  help: { type: "boolean", short: "h" },
} });

if (values.help) {
  process.stdout.write("Usage: pnpm run profile:typecheck [--trace] [--force] [--project TSCONFIG]\nDefault: profile the real tsrs gate; --force requests a cold check.\n--trace: use installed official TypeScript with a private cache for deep diagnosis, not gate acceptance.\nLogs and reports: apps/<app>/.cache/check-performance/. See tools/check-performance/README.md.\n");
} else {
  process.exitCode = await profile();
}

async function profile() {
  const application = checkApplication();
  const project = resolve(values.project ?? join(application.appRoot, "tsconfig.json"));
  const run = createProfileRun({ application, project });
  process.stderr.write(`[typecheck-profile] ${run.directory}\n`);

  let code = await executeProfileStep({ run, ...checkStage({ name: "i18n:check" }) });
  if (code === 0) {
    code = await profileCompiler({ run, project });
  }
  run.metadata.status = "finished";
  run.metadata.exitCode = code;
  run.metadata.finishedAt = new Date().toISOString();
  run.save();
  process.stderr.write(`[typecheck-profile] exit ${code}; result.json and compiler.log in ${run.directory}\n`);
  return code;
}

function createProfileRun({ application, project }) {
  const base = join(application.cacheRoot, "check-performance");
  mkdirSync(base, { recursive: true });
  const directory = mkdtempSync(join(base, "typecheck-"));
  const log = join(directory, "compiler.log");
  const compiler = values.trace ? "typescript" : "tsrs";
  const compilerPackage = fileURLToPath(import.meta.resolve(`${compiler}/package.json`));
  const metadata = {
    compiler, version: JSON.parse(readFileSync(compilerPackage, "utf8")).version,
    node: process.version, application: application.id, project, root: application.repoRoot,
    mode: values.trace ? "diagnostic-trace" : "native-gate",
    cache: values.trace ? "private-cold" : values.force ? "forced" : "existing",
    host: { cpus: availableParallelism(), load: loadavg(), totalBytes: totalmem() },
    startedAt: new Date().toISOString(), status: "running", steps: [],
  };
  const save = () => writeFileSync(join(directory, "result.json"), JSON.stringify(metadata, null, 2));
  save();
  return { directory, log, metadata, save };
}

async function executeProfileStep({ run, command, args }) {
  const started = performance.now();
  const step = { command, args, status: "running" };
  run.metadata.steps.push(step);
  run.save();
  const child = spawn(command, args, { stdio: ["ignore", "pipe", "pipe"] });
  child.stdout.on("data", (chunk) => {
    appendFileSync(run.log, chunk);
    process.stdout.write(chunk);
  });
  child.stderr.on("data", (chunk) => {
    appendFileSync(run.log, chunk);
    process.stderr.write(chunk);
  });
  const result = await new Promise((complete) => {
    child.once("error", (error) => {
      process.stderr.write(`${error.message}\n`);
      complete({ exitCode: 127, error: error.message });
    });
    child.once("close", (exitCode, signal) => complete({ exitCode: exitCode ?? (signal === "SIGTERM" ? 143 : 1), signal }));
  });
  Object.assign(step, result, { status: "finished", wallMs: performance.now() - started });
  run.save();
  return result.exitCode;
}

async function profileCompiler({ run, project }) {
  if (!values.trace) {
    return executeProfileStep({ run, ...checkStage({ name: "compiler", project, args: [
      "--verbose", "--extendedDiagnostics", "--pretty", "false", ...(values.force ? ["--force"] : []),
    ] }) });
  }

  const cli = fileURLToPath(new URL("bin/tsc", import.meta.resolve("typescript/package.json")));
  let code = await executeProfileStep({ run, command: process.execPath, args: [
    cli, "--project", project, "--noEmit", "--incremental", "--tsBuildInfoFile", join(run.directory, "cache.tsbuildinfo"),
    "--extendedDiagnostics", "--pretty", "false", "--generateTrace", join(run.directory, "trace"),
  ] });
  try {
    const report = await summarizeTypeScriptTrace(join(run.directory, "trace/trace.json"));
    writeFileSync(join(run.directory, "trace-summary.json"), JSON.stringify(report, null, 2));
  } catch (error) {
    run.metadata.profileError = error.message;
    code ||= 1;
  }
  return code;
}
