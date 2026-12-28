import { spawn } from "node:child_process";
import { createServer } from "node:net";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { mkdtempSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { projectBrowserHttpPolicy } from "@xsaas/saas-server/contracts/browser-http.ts";
import { appAliases } from "../application/context.mjs";

const STARTUP_TIMEOUT_MS = 120_000;
const COMMAND_TIMEOUT_MS = 120_000;
const REQUEST_TIMEOUT_MS = 2_000;
const POLL_INTERVAL_MS = 200;
// Finish owned-group cleanup before the check supervisor's two-second parent escalation.
const STOP_GRACE_MS = 1_000;
const LOG_TAIL_LENGTH = 24_000;
const CANDIDATE_SECRET = "release-candidate-local-auth-secret-only";
const FOREIGN_ORIGIN = "https://foreign.release-candidate.example.test";

/** Select an installed private RPC from the same ingress and native policy consumed by the host. */
export function selectCandidatePrivateOperation({ routes, contract }) {
  for (const route of routes) {
    const procedure = contract[route.operationId]?.["~orpc"];
    if (route.transport !== "rpc" || route.method !== "POST" || !procedure
      || procedure.route.operationId !== route.operationId || procedure.meta.capability) {
      continue;
    }
    const policy = projectBrowserHttpPolicy(procedure.meta);
    if (["session", "verified", "admin"].includes(policy.auth)) {
      return { method: route.method, path: route.path, operationId: route.operationId };
    }
  }
  throw new Error("Selected application has no installed private browser RPC for candidate admission verification.");
}

/** Read the bundler-source contract through the same Vite SSR mechanism as Actions generation. */
export async function loadCandidatePrivateOperation({ context, createServerImpl = createContractServer, processRef = process, exit = (code) => process.exit(code) }) {
  const parent = path.join(context.cacheRoot, "release-contract");
  mkdirSync(parent, { recursive: true });
  const cacheDir = mkdtempSync(path.join(parent, "run-"));
  const abort = new AbortController();
  let server;
  let interruptedCode;
  const onSignal = (code) => {
    interruptedCode ??= code;
    abort.abort(new Error("Candidate contract loading was cancelled."));
  };
  const onInterrupt = () => onSignal(130);
  const onTerminate = () => onSignal(143);
  processRef.once("SIGINT", onInterrupt);
  processRef.once("SIGTERM", onTerminate);
  try {
    server = await createServerImpl({
      root: context.repoRoot, configFile: false, envFile: false, publicDir: false, cacheDir,
      logLevel: "error", appType: "custom",
      server: { middlewareMode: true, watch: null, ws: false },
      optimizeDeps: { noDiscovery: true, include: [] },
      ssr: { optimizeDeps: { noDiscovery: true, include: [] } },
      resolve: { alias: [
        ...appAliases(context).vite,
        { find: /^server-only$/, replacement: fileURLToPath(new URL("../utils/noop-module.mjs", import.meta.url)) },
        { find: "cloudflare:workers", replacement: fileURLToPath(new URL("../utils/workers-runtime-stub.mjs", import.meta.url)) },
      ] },
    });
    abort.signal.throwIfAborted();
    const cancelled = new Promise((_, reject) => {
      abort.signal.addEventListener("abort", () => reject(abort.signal.reason), { once: true });
    });
    const loaded = Promise.all([
      server.ssrLoadModule(path.join(context.generatedRoot, "http/ingress.ts")),
      server.ssrLoadModule(path.join(context.generatedRoot, "browser/contract.ts")),
    ]).then(([ingress, contracts]) => selectCandidatePrivateOperation({ routes: ingress.browserHttpRoutes, contract: contracts.browserActionContract }));
    return await Promise.race([loaded, cancelled]);
  } finally {
    try {
      await server?.close();
    } finally {
      processRef.off("SIGINT", onInterrupt);
      processRef.off("SIGTERM", onTerminate);
      rmSync(cacheDir, { recursive: true, force: true });
      if (interruptedCode !== undefined) {
        exit(interruptedCode);
      }
    }
  }
}

async function createContractServer(config) {
  const nodeEnvironment = process.env.NODE_ENV;
  try {
    const { createServer } = await import("vite");
    return await createServer(config);
  } finally {
    if (nodeEnvironment === undefined) {
      delete process.env.NODE_ENV;
    } else {
      process.env.NODE_ENV = nodeEnvironment;
    }
  }
}

/**
 * Build the only native command used to run a sealed candidate. It consumes the built Wrangler
 * file directly; the local values are process-level bindings and never alter candidate bytes.
 */
export function candidateRuntimeArgs({ configPath, origin, port, stateRoot, authSecret = CANDIDATE_SECRET }) {
  return [
    "wrangler", "dev", "--local", `--config=${configPath}`, `--port=${port}`,
    `--local-upstream=${new URL(origin).host}`, `--persist-to=${stateRoot}`,
    "--var", "APP_TEST_MODE:false",
    "--var", `NEXT_PUBLIC_SITE_URL:${origin}`,
    "--var", `AUTH_SECRET:${authSecret}`,
  ];
}

/** Keep candidate runtime evidence explicit: startup, worker readiness, anonymous refusal and foreign-origin refusal. */
export function evaluateCandidateRuntime({ ready, readiness, anonymous, foreignOrigin }) {
  if (ready.status !== 200 || ready.body?.session !== null) {
    throw new Error("Fixed candidate did not return an anonymous session response.");
  }
  if (readiness?.status !== 200 || readiness.body?.ok !== true) {
    throw new Error(`Fixed candidate worker readiness probe failed (status ${readiness?.status ?? "missing"}).`);
  }
  if (anonymous.status !== 401) {
    throw new Error(`Fixed candidate did not refuse an anonymous private operation (status ${anonymous.status}).`);
  }
  if (foreignOrigin.status !== 403) {
    throw new Error(`Fixed candidate did not refuse a foreign-origin operation (status ${foreignOrigin.status}).`);
  }
  return {
    readyStatus: ready.status,
    readinessStatus: readiness.status,
    anonymousStatus: anonymous.status,
    foreignOriginStatus: foreignOrigin.status,
  };
}

/** Own candidate subprocess groups through normal cleanup and parent cancellation. */
export function createCandidateProcessLifetime({ records, processRef = process, exit = (code) => process.exit(code), graceMs = STOP_GRACE_MS }) {
  let stopPromise;
  const stop = () => {
    stopPromise ??= stopOwned({ records, graceMs });
    return stopPromise;
  };
  const onInterrupt = () => exitAfterCleanup({ stop, exit, code: 130 });
  const onTerminate = () => exitAfterCleanup({ stop, exit, code: 143 });
  const onExit = () => {
    for (const record of [...records].reverse()) {
      signalOwned({ child: record.child, signal: "SIGKILL" });
    }
  };
  processRef.once("SIGINT", onInterrupt);
  processRef.once("SIGTERM", onTerminate);
  processRef.once("exit", onExit);
  return {
    stop,
    dispose() {
      processRef.off("SIGINT", onInterrupt);
      processRef.off("SIGTERM", onTerminate);
      processRef.off("exit", onExit);
    },
  };
}

/** Run a fixed production candidate against disposable local bindings without rebuilding it. */
export async function runReleaseCandidate({ context, configPath = path.join(context.hostOutputRoot, "server/wrangler.json"), fetchImpl = fetch }) {
  const operation = await loadCandidatePrivateOperation({ context });
  const config = JSON.parse(readFileSync(configPath, "utf8"));
  const database = config.d1_databases?.find((entry) => entry.binding === "D1_DB");
  if (!database?.database_name) {
    throw new Error("Candidate runtime requires the selected built D1_DB binding.");
  }
  const parent = path.join(context.cacheRoot, "release-runtime");
  mkdirSync(parent, { recursive: true });
  const runRoot = mkdtempSync(path.join(parent, "run-"));
  const stateRoot = path.join(runRoot, "wrangler-state");
  mkdirSync(stateRoot, { recursive: true });
  const port = Number(process.env.RELEASE_CANDIDATE_PORT ?? Number(context.ports.host) + 1000);
  if (!Number.isInteger(port) || port < 1 || port > 65_535) {
    throw new Error("A valid RELEASE_CANDIDATE_PORT or application host port is required.");
  }
  const origin = `http://127.0.0.1:${port}`;
  const records = [];
  const inheritedEnv = Object.fromEntries(Object.entries(process.env).filter(([name]) => name !== "CLOUDFLARE_API_TOKEN"));
  const runtimeEnv = {
    ...inheritedEnv,
    NODE_ENV: "production",
    XSAAS_APP: context.id,
    CLOUDFLARE_VITE_FORCE_LOCAL: "true",
    WRANGLER_SEND_METRICS: "false",
    X_LOCAL_EXPLORER: "true",
  };
  const lifetime = createCandidateProcessLifetime({ records });
  let successful = false;

  try {
    await assertPortAvailable(port);
    const nativeConfigArgs = ["exec", "wrangler", "--config", configPath, "d1"];
    await runCandidateCommand({
      name: "candidate migrations",
      command: "pnpm",
      args: [...nativeConfigArgs, "migrations", "apply", database.database_name, "--local", "--persist-to", stateRoot],
      cwd: context.hostRoot,
      env: runtimeEnv,
      input: "yes\n",
      records,
      runRoot,
    });
    const seed = path.join(context.databaseRoot, "seed.sql");
    if (existsSync(seed)) {
      await runCandidateCommand({
        name: "candidate seed",
        command: "pnpm",
        args: [...nativeConfigArgs, "execute", database.database_name, "--local", "--persist-to", stateRoot, "--file", seed],
        cwd: context.hostRoot,
        env: runtimeEnv,
        records,
        runRoot,
      });
    }
    const fixturePreparation = path.join(context.appRoot, "tests/fixtures/prepare.mjs");
    if (existsSync(fixturePreparation)) {
      await runCandidateCommand({
        name: "candidate fixture",
        command: process.execPath,
        args: ["--conditions=react-server", fixturePreparation, "--state-root", stateRoot],
        cwd: context.repoRoot,
        env: runtimeEnv,
        records,
        runRoot,
      });
    }
    const server = startCommand({
      name: "candidate worker",
      command: "pnpm",
      args: candidateRuntimeArgs({ configPath, origin, port, stateRoot }),
      cwd: context.hostRoot,
      env: runtimeEnv,
      records,
      runRoot,
    });
    const ready = await waitForReadiness({ record: server, url: `${origin}/api/get-session`, fetchImpl });
    const readiness = await probeWorkerReadiness({ fetchImpl, url: `${origin}/_worker/ready` });
    const anonymous = await requestJson({
      fetchImpl,
      url: `${origin}${operation.path}`,
      origin,
      body: JSON.stringify({ json: null }),
    });
    const foreignOrigin = await requestJson({
      fetchImpl,
      url: `${origin}${operation.path}`,
      origin: FOREIGN_ORIGIN,
      body: "{",
    });
    const evidence = evaluateCandidateRuntime({ ready, readiness, anonymous, foreignOrigin });
    successful = true;
    return { app: context.id, origin, operation, evidence };
  } catch (error) {
    throw new Error(`Fixed candidate runtime failed; disposable evidence is retained at ${runRoot}.`, { cause: error });
  } finally {
    try {
      await lifetime.stop();
    } finally {
      lifetime.dispose();
    }
    if (successful) {
      rmSync(runRoot, { recursive: true, force: true });
    }
  }
}

function startCommand({ name, command, args, cwd, env, input = "", records, runRoot }) {
  const logFile = path.join(runRoot, `${name.replaceAll(" ", "-")}.log`);
  const child = spawn(command, args, { cwd, env, detached: true, stdio: ["pipe", "pipe", "pipe"] });
  const record = { child, logFile, tail: "", error: undefined };
  record.closed = new Promise((resolveClosed) => {
    child.once("close", (code, signal) => resolveClosed({ code, signal }));
  });
  child.once("error", (error) => { record.error = error; });
  for (const stream of [child.stdout, child.stderr]) {
    stream.on("data", (chunk) => {
      const output = chunk.toString().replaceAll(CANDIDATE_SECRET, "[redacted]");
      record.tail = (record.tail + output).slice(-LOG_TAIL_LENGTH);
      writeFileSync(logFile, record.tail);
    });
  }
  child.stdin.on("error", (error) => {
    if (error.code !== "EPIPE") {
      record.error = error;
    }
  });
  child.stdin.end(input);
  records.push(record);
  return record;
}

export async function runCandidateCommand({ timeoutMs = COMMAND_TIMEOUT_MS, cleanupGraceMs = STOP_GRACE_MS, ...options }) {
  const record = startCommand(options);
  let timer;
  let deadlineExpired = false;
  try {
    const result = await Promise.race([
      record.closed,
      new Promise((_, reject) => {
        timer = setTimeout(() => {
          deadlineExpired = true;
          reject(new Error(`${options.name} exceeded its native command deadline.\n${record.tail}`));
        }, timeoutMs);
      }),
    ]);
    if (record.error || result.code !== 0) {
      throw new Error(`${options.name} failed (${result.code ?? result.signal}).\n${record.tail}`, { cause: record.error });
    }
  } catch (error) {
    if (deadlineExpired) {
      await stopOwned({ records: [record], graceMs: cleanupGraceMs });
    }
    throw error;
  } finally {
    clearTimeout(timer);
  }
}

async function waitForReadiness({ record, url, fetchImpl }) {
  const deadline = Date.now() + STARTUP_TIMEOUT_MS;
  let lastError;
  while (Date.now() < deadline) {
    if (record.error || record.child.exitCode !== null || record.child.signalCode !== null) {
      throw new Error(`Candidate worker exited before ${url} was ready.\n${record.tail}`, { cause: record.error });
    }
    try {
      const response = await fetchImpl(url, { redirect: "manual", signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) });
      const text = await response.text();
      const body = JSON.parse(text);
      if (response.ok && body.session === null) {
        return { status: response.status, body };
      }
      lastError = new Error(`Unexpected readiness response ${response.status}.`);
    } catch (error) {
      lastError = error;
    }
    await new Promise((resolveDelay) => {
      setTimeout(resolveDelay, POLL_INTERVAL_MS);
    });
  }
  throw new Error(`Timed out waiting for candidate ${url}.`, { cause: lastError });
}

async function probeWorkerReadiness({ fetchImpl, url }) {
  const response = await fetchImpl(url, {
    redirect: "manual",
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });
  const text = await response.text();
  let body = null;
  try {
    body = JSON.parse(text);
  } catch {
    body = null;
  }
  return { status: response.status, body };
}

async function requestJson({ fetchImpl, url, origin, body }) {
  const response = await fetchImpl(url, {
    method: "POST",
    headers: { origin, "content-type": "application/json" },
    body,
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });
  await response.text();
  return { status: response.status };
}

async function stopOwned({ records, graceMs = STOP_GRACE_MS }) {
  for (const record of [...records].reverse()) {
    signalOwned({ child: record.child, signal: "SIGTERM" });
  }
  let graceTimer;
  try {
    await Promise.race([
      Promise.all(records.map((record) => record.closed)),
      new Promise((resolveDelay) => {
        graceTimer = setTimeout(resolveDelay, graceMs);
      }),
    ]);
  } finally {
    clearTimeout(graceTimer);
  }
  for (const record of records) {
    signalOwned({ child: record.child, signal: "SIGKILL" });
  }
  await Promise.all(records.map((record) => record.closed));
}

function exitAfterCleanup({ stop, exit, code }) {
  void stop().then(
    () => exit(code),
    () => exit(1),
  );
}

async function assertPortAvailable(port) {
  await new Promise((resolvePort, rejectPort) => {
    const server = createServer();
    server.once("error", (error) => rejectPort(new Error(`Release candidate port ${port} is already in use.`, { cause: error })));
    server.listen({ port, host: "127.0.0.1", exclusive: true }, () => server.close((error) => error ? rejectPort(error) : resolvePort()));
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
