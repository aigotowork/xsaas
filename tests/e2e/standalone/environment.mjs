import { spawn } from "node:child_process";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { existsSync, writeFileSync } from "node:fs";
import { createServer } from "node:net";
import { dirname, join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { parseEnv } from "node:util";
import { resolveApplicationContext } from "@xsaas/tooling/application/context.mjs";
import { applicationEnvironment } from "@xsaas/tooling/application/launcher.mjs";
import { parseWranglerConfig } from "@xsaas/tooling/utils/parse-wrangler.mjs";
import { scaleE2ETimeout } from "../environment.mjs";
import { standaloneProbeSource } from "./hmr-probe.mjs";

// Native dependency prebundling and first request compilation belong to setup, not a user action SLO.
const STARTUP_TIMEOUT_MS = 120_000;
const COMMAND_TIMEOUT_MS = 90_000;
const REQUEST_TIMEOUT_MS = 2_000;
const POLL_INTERVAL_MS = 200;
const STOP_GRACE_MS = 3_000;
const LOG_TAIL_LENGTH = 24_000;
const READINESS_FIELD_LENGTH = 512;
const LOOPBACK = "127.0.0.1";

/** Run the original development commands with disposable local inputs and owned descendants. */
export function createStandaloneEnvironment() {
  const application = resolveApplicationContext();
  const origins = Object.fromEntries(Object.entries(application.ports).map(([surface, port]) => [surface, `http://${LOOPBACK}:${port}`]));
  const processes = [];
  let fixture;
  let stopPromise;
  let runtimeEnv;

  async function start() {
    // Strict native ports must be free before any isolated database is prepared.
    await Promise.all(Object.values(application.ports).map(assertPortAvailable));
    const parent = join(application.cacheRoot, "standalone");
    await mkdir(parent, { recursive: true });
    const runRoot = await mkdtemp(join(parent, "run-"));
    const stateRoot = join(runRoot, "wrangler-state");
    const hmr = Object.fromEntries(["client", "admin"].map((surface) => {
      const path = join(runRoot, `${surface}-hmr.ts`);
      return [surface, { path, pathname: "/@fs" + pathToFileURL(path).pathname }];
    }));
    fixture = { applicationId: application.id, runRoot, stateRoot, origins, hmr };
    const configPath = join(runRoot, "wrangler.json");
    const exampleEnv = parseEnv(await readFile(application.envExamplePath, "utf8"));
    const localVars = {
      ...exampleEnv,
      NODE_ENV: "development",
      APP_TEST_MODE: "true",
      AUTH_SECRET: "standalone-auth-secret-for-disposable-local-d1-only",
      NEXT_PUBLIC_SITE_URL: origins.host,
      NEXT_PUBLIC_TURNSTILE_SITE_KEY: "",
      TURNSTILE_SECRET_KEY: "",
    };
    const config = parseWranglerConfig({ context: application });
    const database = config.d1_databases?.find((entry) => entry.binding === "D1_DB");
    if (!database?.database_name || typeof config.main !== "string") {
      throw new Error("Standalone acceptance requires the native Worker entry and D1_DB configuration.");
    }
    const configRoot = dirname(application.wranglerConfigPath);
    const localConfig = {
      ...config,
      main: resolve(configRoot, config.main),
      ...(config.assets?.directory ? { assets: { ...config.assets, directory: resolve(configRoot, config.assets.directory) } } : {}),
      d1_databases: config.d1_databases.map((entry) => ({
        ...entry,
        ...(entry.migrations_dir ? { migrations_dir: resolve(configRoot, entry.migrations_dir) } : {}),
        ...(entry.migrations_pattern ? { migrations_pattern: resolve(configRoot, entry.migrations_pattern) } : {}),
      })),
      vars: { ...config.vars, ...localVars },
    };
    await Promise.all([
      writeFile(configPath, JSON.stringify(localConfig) + "\n", { mode: 0o600, flag: "wx" }),
      writeFile(join(runRoot, ".dev.vars"), Object.entries(localVars).map(([key, value]) => `${key}=${JSON.stringify(value)}`).join("\n") + "\n", { mode: 0o600, flag: "wx" }),
      ...Object.values(hmr).map((probe) => writeFile(probe.path, standaloneProbeSource("initial"), { flag: "wx" })),
    ]);
    runtimeEnv = applicationEnvironment({ context: application, env: {
      ...process.env, ...localVars,
      CLOUDFLARE_VITE_FORCE_LOCAL: "true",
      CLOUDFLARE_VITE_WRANGLER_CONFIG_PATH: configPath,
      XSAAS_DEV_STATE_ROOT: stateRoot,
      WRANGLER_SEND_METRICS: "false",
    } });
    process.once("exit", terminateOwned);
    process.once("SIGINT", onInterrupt);
    process.once("SIGTERM", onTerminate);

    const nativeConfigArgs = ["exec", "wrangler", "--config", application.wranglerConfigPath, "d1"];
    await runCommand({ name: "migrations", command: "pnpm", args: [...nativeConfigArgs, "migrations", "apply", database.database_name, "--local", "--persist-to", stateRoot], input: "yes\n" });
    await runCommand({ name: "seed", command: "pnpm", args: [...nativeConfigArgs, "execute", database.database_name, "--local", "--persist-to", stateRoot, "--file", join(application.databaseRoot, "seed.sql")] });
    const fixturePreparation = join(application.appRoot, "tests/fixtures/prepare.mjs");
    if (existsSync(fixturePreparation)) {
      await runCommand({ name: "application fixture", command: process.execPath, args: ["--conditions=react-server", fixturePreparation, "--state-root", stateRoot] });
    }
    const host = startNativeServer("host");
    await waitForServer({ child: host, url: `${origins.host}/api/get-session`, json: true });
    for (const surface of ["client", "admin"]) {
      const child = startNativeServer(surface);
      await waitForServer({ child, url: `${origins[surface]}/@vite/client`, json: false });
    }
    process.stdout.write(`[standalone] Native host/client/admin ready; isolated artifacts: ${runRoot}\n`);
  }

  function startChild({ name, command, args, input }) {
    const logFile = join(fixture.runRoot, `${name}.log`);
    const child = spawn(command, args, {
      cwd: application.repoRoot, env: runtimeEnv, detached: true, stdio: ["pipe", "pipe", "pipe"],
    });
    const record = { child, logFile, tail: "", error: undefined };
    record.closed = new Promise((resolveClosed) => {
      child.once("close", (code, signal) => resolveClosed({ code, signal }));
    });
    child.once("error", (error) => { record.error = error; });
    for (const stream of [child.stdout, child.stderr]) {
      stream.on("data", (chunk) => {
        record.tail = (record.tail + chunk.toString()).slice(-LOG_TAIL_LENGTH);
        writeFileSync(logFile, record.tail);
      });
    }
    child.stdin.on("error", (error) => {
      if (error.code !== "EPIPE") {
        record.error = error;
      }
    });
    child.stdin.end(input);
    processes.push(record);
    return record;
  }

  function startNativeServer(surface) {
    return startChild({ name: surface, command: process.execPath, args: [
      join(application.repoRoot, "packages/tooling/src/application/command.mjs"),
      "--app", application.id, `dev:${surface}`, "--host", LOOPBACK,
    ] });
  }

  async function runCommand(options) {
    const record = startChild(options);
    let timer;
    try {
      const result = await Promise.race([
        record.closed,
        new Promise((_, reject) => {
          timer = setTimeout(() => reject(new Error(`${options.name} exceeded its native command deadline.\n${record.tail}`)), scaleE2ETimeout(COMMAND_TIMEOUT_MS));
        }),
      ]);
      if (record.error || result.code !== 0) {
        throw new Error(`${options.name} failed (${result.code ?? result.signal}).\n${record.tail}`, { cause: record.error });
      }
    } finally {
      clearTimeout(timer);
    }
  }

  async function waitForServer({ child: record, url, json }) {
    const startedAt = Date.now();
    const budgetMs = scaleE2ETimeout(STARTUP_TIMEOUT_MS);
    const deadline = startedAt + budgetMs;
    let attempts = 0;
    let lastAttempt = null;
    let lastResponse = null;
    while (Date.now() < deadline) {
      if (record.error || record.child.exitCode !== null || record.child.signalCode !== null) {
        throw await readinessFailure(`Native dev server exited before ${url} was ready.`);
      }
      const attemptStartedAt = Date.now();
      lastAttempt = { number: ++attempts, phase: "fetch", durationMs: 0, error: null };
      try {
        const response = await fetch(url, { signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS), redirect: "manual" });
        lastAttempt.phase = "headers";
        lastResponse = {
          attempt: attempts, receivedAfterMs: Date.now() - startedAt, durationMs: null,
          status: response.status, statusText: response.statusText.slice(0, READINESS_FIELD_LENGTH), type: response.type,
          contentType: response.headers.get("content-type")?.slice(0, READINESS_FIELD_LENGTH) ?? null,
          location: response.headers.get("location")?.slice(0, READINESS_FIELD_LENGTH) ?? null,
          bodyExcerpt: null, jsonParsed: null, predicate: null,
        };
        lastAttempt.phase = "body";
        const text = await response.text();
        lastResponse.bodyExcerpt = text.slice(0, READINESS_FIELD_LENGTH);
        if (json) {
          lastAttempt.phase = "json";
          lastResponse.jsonParsed = false;
        }
        const body = json ? JSON.parse(text) : text;
        if (json) {
          lastResponse.jsonParsed = true;
        }
        lastAttempt.phase = "predicate";
        lastResponse.predicate = response.ok && (!json || body.session === null);
        if (lastResponse.predicate) {
          return;
        }
        lastAttempt.error = describeReadinessError(new Error(`Unexpected native readiness response: ${response.status}`));
      } catch (error) {
        lastAttempt.error = describeReadinessError(error);
      } finally {
        lastAttempt.durationMs = Date.now() - attemptStartedAt;
        if (lastResponse?.attempt === attempts) {
          lastResponse.durationMs = lastAttempt.durationMs;
        }
      }
      await new Promise((resolveDelay) => {
        setTimeout(resolveDelay, POLL_INTERVAL_MS);
      });
    }
    throw await readinessFailure(`Timed out waiting for native ${url}.`);

    async function readinessFailure(message) {
      const diagnosticPath = record.logFile.replace(/\.log$/, "-readiness-failure.json");
      const diagnostic = {
        url, attempts, elapsedMs: Date.now() - startedAt, budgetMs,
        requestTimeoutMs: REQUEST_TIMEOUT_MS, pollIntervalMs: POLL_INTERVAL_MS,
        lastAttempt, lastResponse,
        server: { exitCode: record.child.exitCode, signalCode: record.child.signalCode, error: describeReadinessError(record.error) },
        writeError: null,
      };
      try {
        await writeFile(diagnosticPath, JSON.stringify(diagnostic, null, 2) + "\n", { mode: 0o600 });
      } catch (error) {
        diagnostic.writeError = describeReadinessError(error);
      }
      // Vitest mutates cause.name while printing; native DOMException getters are read-only.
      return new Error(`${message}\nReadiness evidence: ${diagnosticPath}\n${JSON.stringify(diagnostic)}\n${record.tail}`);
    }
  }

  function terminateOwned() {
    for (const record of [...processes].reverse()) {
      signalOwned({ child: record.child, signal: "SIGTERM" });
    }
  }

  async function stopOwned() {
    terminateOwned();
    await Promise.race([
      Promise.all(processes.map((record) => record.closed)),
      new Promise((resolveDelay) => {
        setTimeout(resolveDelay, STOP_GRACE_MS);
      }),
    ]);
    // A launcher can exit before a grandchild; signal the owned groups even after it closes.
    for (const record of processes) {
      signalOwned({ child: record.child, signal: "SIGKILL" });
    }
    await Promise.all(processes.map((record) => record.closed));
    process.removeListener("exit", terminateOwned);
    process.removeListener("SIGINT", onInterrupt);
    process.removeListener("SIGTERM", onTerminate);
    if (fixture) {
      await Promise.all([
        rm(fixture.stateRoot, { recursive: true, force: true }),
        ...["wrangler.json", ".dev.vars", "client-hmr.ts", "admin-hmr.ts"].map((name) => rm(join(fixture.runRoot, name), { force: true })),
      ]);
    }
  }

  function stop() {
    stopPromise ??= stopOwned();
    return stopPromise;
  }

  function onInterrupt() {
    void stop().finally(() => process.exit(130));
  }

  function onTerminate() {
    void stop().finally(() => process.exit(143));
  }

  return {
    get fixture() {
      if (!fixture) {
        throw new Error("Start the standalone environment before reading its fixture.");
      }
      return fixture;
    },
    start, stop,
  };
}

function describeReadinessError(error) {
  if (error === undefined || error === null) {
    return null;
  }
  const description = scalarFields(error);
  if (typeof error === "object" && error.cause !== undefined) {
    description.cause = scalarFields(error.cause);
  }
  return description;

  function scalarFields(value) {
    if (typeof value !== "object" || value === null) {
      return { message: String(value).slice(0, READINESS_FIELD_LENGTH) };
    }
    const fields = {};
    for (const key of ["name", "message", "code", "syscall", "address", "port"]) {
      const field = value[key];
      if (typeof field === "string") {
        fields[key] = field.slice(0, READINESS_FIELD_LENGTH);
      } else if (typeof field === "number" || typeof field === "boolean") {
        fields[key] = field;
      }
    }
    return fields;
  }
}

async function assertPortAvailable(port) {
  await new Promise((resolvePort, rejectPort) => {
    const server = createServer();
    server.once("error", (error) => rejectPort(new Error(`Native standalone port ${port} is already in use; stop the existing dev server.`, { cause: error })));
    server.listen({ port, host: LOOPBACK, exclusive: true }, () => server.close((error) => error ? rejectPort(error) : resolvePort()));
  });
}

function signalOwned({ child, signal }) {
  if (!child.pid) {
    return;
  }
  try {
    process.kill(-child.pid, signal);
  } catch (error) {
    if (error.code !== "ESRCH") {
      throw error;
    }
  }
}
