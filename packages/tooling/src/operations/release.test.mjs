import { createHash } from "node:crypto";
import { spawn, spawnSync } from "node:child_process";
import { EventEmitter } from "node:events";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { createConnection } from "node:net";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, describe, expect, test, vi } from "vitest";

import { resolveApplicationContext } from "../application/context.mjs";
import { applicationEnvironment } from "../application/launcher.mjs";
import { parseWranglerConfig } from "../utils/parse-wrangler.mjs";
import { createReleaseCandidate, verifyReleaseCandidate } from "./release-artifact.mjs";
import { buildReleaseCandidate } from "./release-build.mjs";
import { verifyReleaseMigrations } from "./release-migrations.mjs";
import { applicationGithubVariablePrefix, planApplicationRelease, requireReleaseReady, selectedGithubVariables } from "./release-plan.mjs";
import { purgeReleaseCache } from "./release-purge.mjs";
import { candidateRuntimeArgs, createCandidateProcessLifetime, evaluateCandidateRuntime, loadCandidatePrivateOperation, runCandidateCommand, selectCandidatePrivateOperation } from "./release-runtime.mjs";

const roots = [];
const COMMIT = "a".repeat(40);
afterEach(() => {
  for (const root of roots.splice(0)) {
    rmSync(root, { recursive: true, force: true });
  }
});

describe("independent application release preparation", () => {
  test.each(["alpha", "beta"])("%s owns every target and does not consume another application's variables", (id) => {
    const fixture = applicationFixture({ id });
    const plan = planApplicationRelease(fixture);
    expect(applicationGithubVariablePrefix(fixture.context)).toBe(plan.variablePrefix);
    expect(plan.problems).toEqual([]);
    expect(plan).toMatchObject({ app: id, artifact: `vinext-release-${id}`, concurrency: `deploy-production-${id}`, target: { worker: `${id}-worker`, database: `${id}-db`, siteUrl: fixture.siteUrl } });
    expect(plan.paths.wrangler).toBe(`apps/${id}/host/wrangler.jsonc`);
    expect(plan.paths.metrics).toBe(`apps/${id}/metrics/${id}-deploy-size-history.jsonl`);
    expect(selectedGithubVariables({ context: fixture.context, variables: { ...fixture.variables, CLOUDFLARE_ACCOUNT_ID: "wrong", NEXT_PUBLIC_SITE_URL: "https://other.example.org" } })).toEqual({ CLOUDFLARE_ACCOUNT_ID: fixture.config.account_id });
  });

  test("real Starter ships sanitized placeholder bindings until setup configures production; Example reports its local-only state", () => {
    const starter = resolveApplicationContext({ app: "starter" });
    const config = parseWranglerConfig({ context: starter });
    const plan = planApplicationRelease({ context: starter, variables: {} });
    expect(plan).toMatchObject({ automatic: true, variablePrefix: "", target: { worker: config.name, database: config.d1_databases.find((entry) => entry.binding === "D1_DB").database_name } });
    expect(plan.problems.join("\n")).toMatch(/account_id/);
    expect(plan.problems.join("\n")).toMatch(/local-only/);
    expect(() => requireReleaseReady(plan)).toThrow(/not ready/);
    const example = planApplicationRelease({ context: resolveApplicationContext({ app: "example" }), variables: {} });
    expect(example.automatic).toBe(false);
    expect(example.target.worker).not.toBe(plan.target.worker);
    expect(example.problems.join("\n")).toMatch(/No release.json/);
    expect(example.problems.join("\n")).toMatch(/local-only/);
    expect(() => requireReleaseReady(example)).toThrow(/not ready/);
  });

  test.each([
    ["wrong account", { XSAAS_ALPHA_CLOUDFLARE_ACCOUNT_ID: "b".repeat(32) }, /account_id/],
    ["wrong origin", { XSAAS_ALPHA_NEXT_PUBLIC_SITE_URL: "https://other.example.org" }, /routes/],
    ["local origin", { XSAAS_ALPHA_NEXT_PUBLIC_SITE_URL: "http://localhost:4310" }, /local origin/],
  ])("refuses %s before any remote action", (_, variables, pattern) => {
    const fixture = applicationFixture({});
    const plan = planApplicationRelease({ context: fixture.context, variables: { ...fixture.variables, ...variables } });
    expect(plan.problems.join("\n")).toMatch(pattern);
    expect(() => requireReleaseReady(plan)).toThrow();
  });

  test("missing selection fails instead of falling back", () => {
    expect(() => resolveApplicationContext({ app: "" })).toThrow(/no default/);
  });

  test("a prefix without a release declaration does not establish release readiness", () => {
    const fixture = applicationFixture({ id: "alpha" });
    rmSync(path.join(fixture.context.appRoot, "release.json"));
    expect(applicationGithubVariablePrefix(fixture.context)).toBe("XSAAS_ALPHA_");
    const plan = planApplicationRelease(fixture);
    expect(plan.problems.join("\n")).toMatch(/No release.json/);
    expect(() => requireReleaseReady(plan)).toThrow(/not ready/);
  });
});

describe("fixed release candidate", () => {
  test("same candidate survives relocation into another runner checkout", () => {
    const fixture = applicationFixture({});
    emitNativeBuild(fixture);
    const candidate = createReleaseCandidate(candidateInput(fixture));
    const relocated = mkdtempSync(path.join(tmpdir(), "relocated-release-"));
    roots.push(relocated);
    cpSync(path.join(fixture.context.repoRoot, "apps"), path.join(relocated, "apps"), { recursive: true });
    expect(verifyReleaseCandidate({ ...candidateInput(fixture), context: resolveApplicationContext({ app: fixture.context.id, root: relocated }), candidate })).toEqual(candidate);
  });

  test.each(["app", "commit", "siteUrl", "buildInputs", "config", "declaration", "history", "worker", "assets"])("refuses altered %s", (change) => {
    const fixture = applicationFixture({});
    emitNativeBuild(fixture);
    const input = candidateInput(fixture);
    const candidate = createReleaseCandidate(input);
    const paths = {
      config: fixture.context.wranglerConfigPath,
      declaration: path.join(fixture.context.appRoot, "release.json"),
      history: path.join(fixture.context.migrationRoot, "0001/migration.sql"),
      worker: path.join(fixture.context.hostOutputRoot, "server/index.js"),
      assets: path.join(fixture.context.hostOutputRoot, "client/asset.js"),
    };
    if (paths[change]) {
      writeFileSync(paths[change], `${readFileSync(paths[change], "utf8")}\n `);
    } else {
      candidate[change] = change === "buildInputs" ? { NEXT_PUBLIC_SITE_URL: "https://other.example.org" } : "wrong";
    }
    expect(() => verifyReleaseCandidate({ ...input, candidate })).toThrow();
  });

  test("refuses foreign built resources, pointers, escaping assets and symlinks", () => {
    const fixture = applicationFixture({});
    for (const mutation of [
      (built) => ({ ...built, name: "other-worker" }),
      (built) => ({ ...built, d1_databases: [] }),
      (built) => ({ ...built, assets: { directory: "../../../other/client" } }),
      (built) => ({ ...built, build: { command: "must-not-execute" } }),
    ]) {
      emitNativeBuild(fixture);
      const filename = path.join(fixture.context.hostOutputRoot, "server/wrangler.json");
      writeFileSync(filename, JSON.stringify(mutation(JSON.parse(readFileSync(filename, "utf8")))));
      expect(() => createReleaseCandidate(candidateInput(fixture))).toThrow();
    }
    emitNativeBuild(fixture);
    symlinkSync(fixture.context.wranglerConfigPath, path.join(fixture.context.hostOutputRoot, "client/foreign"));
    expect(() => createReleaseCandidate(candidateInput(fixture))).toThrow(/regular/);
    rmSync(path.join(fixture.context.hostOutputRoot, "client/foreign"));
    writeFileSync(path.join(fixture.context.hostRoot, ".wrangler/deploy/config.json"), JSON.stringify({ configPath: "../../../../beta/.build/host/server/wrangler.json" }));
    expect(() => createReleaseCandidate(candidateInput(fixture))).toThrow(/pointer/);
  });

  test("accepts native default fields while checking cron and asset identity", () => {
    const fixture = applicationFixture({});
    emitNativeBuild(fixture);
    const filename = path.join(fixture.context.hostOutputRoot, "server/wrangler.json");
    const built = JSON.parse(readFileSync(filename, "utf8"));
    Object.assign(built, { durable_objects: { bindings: [] }, migrations: [], services: [], triggers: {}, upload_source_maps: true });
    writeFileSync(filename, JSON.stringify(built));
    expect(() => createReleaseCandidate(candidateInput(fixture))).not.toThrow();

    for (const mutation of [
      { triggers: { crons: ["*/5 * * * *"] } },
      { assets: { ...built.assets, binding: "FOREIGN_ASSETS" } },
    ]) {
      writeFileSync(filename, JSON.stringify({ ...built, ...mutation }));
      expect(() => createReleaseCandidate(candidateInput(fixture))).toThrow();
    }
  });

  test("accepts native-relative D1 history paths and refuses a foreign built history", () => {
    const fixture = applicationFixture({});
    emitNativeBuild(fixture);
    const filename = path.join(fixture.context.hostOutputRoot, "server/wrangler.json");
    const built = JSON.parse(readFileSync(filename, "utf8"));
    expect(built.d1_databases[0].migrations_dir).toBe("../../../db/migrations");
    expect(built.d1_databases[0].migrations_pattern).toBe("../../../db/migrations/*/migration.sql");
    writeFileSync(filename, JSON.stringify(built));
    expect(() => createReleaseCandidate(candidateInput(fixture))).not.toThrow();

    built.d1_databases[0].migrations_dir = "../../../db/foreign-migrations";
    built.d1_databases[0].migrations_pattern = "../../../db/foreign-migrations/*/migration.sql";
    writeFileSync(filename, JSON.stringify(built));
    expect(() => createReleaseCandidate(candidateInput(fixture))).toThrow(/database or queue resources/);
  });

  test("changing the process origin cannot turn stale E2E output into a release", async () => {
    const fixture = applicationFixture({});
    emitNativeBuild(fixture);
    writeFileSync(path.join(fixture.context.hostOutputRoot, "server/index.js"), 'export default "http://localhost:4310"');
    const build = vi.fn().mockResolvedValue(0);
    await expect(buildReleaseCandidate({ ...candidateInput(fixture), plan: planApplicationRelease(fixture), build })).rejects.toThrow();
    expect(build).toHaveBeenCalledExactlyOnceWith({ context: fixture.context, name: "build" });
    expect(existsSync(fixture.context.hostOutputRoot)).toBe(false);
  });

  test("a failed application build cannot seal old bytes or clear another application's output", async () => {
    const fixture = applicationFixture({});
    emitNativeBuild(fixture);
    const other = path.join(fixture.context.repoRoot, "apps/beta/.build/host/server/index.js");
    mkdirSync(path.dirname(other), { recursive: true });
    writeFileSync(other, "previous accepted beta build");
    await expect(buildReleaseCandidate({ ...candidateInput(fixture), plan: planApplicationRelease(fixture), build: vi.fn().mockResolvedValue(17) })).rejects.toThrow(/exit 17/);
    expect(readFileSync(other, "utf8")).toBe("previous accepted beta build");
    expect(existsSync(path.join(fixture.context.outputRoot, "release-candidate.json"))).toBe(false);
  });

  test("a fresh successful native child can mint only its own application candidate", async () => {
    const fixture = applicationFixture({});
    const candidate = await buildReleaseCandidate({ ...candidateInput(fixture), plan: planApplicationRelease(fixture), build: async () => {
      emitNativeBuild(fixture);
      return 0;
    } });
    expect(verifyReleaseCandidate({ ...candidateInput(fixture), candidate })).toEqual(candidate);
  });
});

describe("fixed candidate runtime admission", () => {
  test("selects an installed private operation from this application's generated inputs", async () => {
    const context = resolveApplicationContext();
    const operation = await loadCandidatePrivateOperation({ context });
    expect(operation).toMatchObject({ method: "POST", path: `/api/browser/operations/${operation.operationId}` });
    expect(operation.operationId).toBeTruthy();
  }, 30_000);

  test("native Node loads this application's selected private operation before candidate runtime", async () => {
    const context = resolveApplicationContext();
    const expected = await loadCandidatePrivateOperation({ context });
    const source = [
      'import { existsSync, readdirSync } from "node:fs";',
      `import { resolveApplicationContext } from ${JSON.stringify(new URL("../application/context.mjs", import.meta.url).href)};`,
      `import { loadCandidatePrivateOperation } from ${JSON.stringify(new URL("./release-runtime.mjs", import.meta.url).href)};`,
      "const context = resolveApplicationContext();",
      `const cache = ${JSON.stringify(path.join(context.cacheRoot, "release-contract"))};`,
      "const directories = () => existsSync(cache) ? readdirSync(cache).sort() : [];",
      "const before = JSON.stringify(directories()); const nodeEnvironment = process.env.NODE_ENV;",
      "const operation = await loadCandidatePrivateOperation({ context });",
      "process.stdout.write(JSON.stringify({ app: context.id, operation, cleaned: before === JSON.stringify(directories()), environmentPreserved: nodeEnvironment === process.env.NODE_ENV }));",
    ].join(" ");
    const child = spawnSync(process.execPath, ["--input-type=module", "--eval", source], { cwd: context.repoRoot, env: applicationEnvironment({ context }), encoding: "utf8", timeout: 30_000 });
    expect(child.stderr).toBe("");
    expect(child.status).toBe(0);
    const result = JSON.parse(child.stdout);
    expect(result.app).toBe(context.id);
    expect(result.operation).toEqual(expected);
    expect(result.cleaned).toBe(true);
    expect(result.environmentPreserved).toBe(true);
  }, 45_000);

  test.each(["success", "open-failure", "failure", "public", "cancel"])("contract source adapter closes and removes its isolated cache on %s", async (outcome) => {
    const { context } = applicationFixture({});
    mkdirSync(path.join(context.repoRoot, "packages"));
    const processRef = new EventEmitter();
    const exit = vi.fn();
    let cacheDir;
    const close = vi.fn(async () => {
      expect(existsSync(cacheDir)).toBe(true);
    });
    const route = { method: "POST", path: "/api/browser/operations/updateSelectedTeam", transport: "rpc", operationId: "updateSelectedTeam" };
    const ssrLoadModule = vi.fn(async (filename) => {
      if (outcome === "cancel") {
        return new Promise(() => {});
      }
      if (outcome === "failure") {
        throw new Error("contract source fixture failure");
      }
      if (filename.endsWith("http/ingress.ts")) {
        return { browserHttpRoutes: [route] };
      }
      return { browserActionContract: { updateSelectedTeam: { "~orpc": { route, meta: { auth: outcome === "public" ? "none" : "session", serverAction: "workspaces" } } } } };
    });
    const createServerImpl = vi.fn(async (config) => {
      cacheDir = config.cacheDir;
      expect(config).toMatchObject({ root: context.repoRoot, configFile: false, envFile: false, publicDir: false, server: { middlewareMode: true, watch: null, ws: false }, optimizeDeps: { noDiscovery: true, include: [] } });
      expect(cacheDir).toContain(path.join(context.cacheRoot, "release-contract/run-"));
      if (outcome === "open-failure") {
        throw new Error("contract source fixture failure");
      }
      return { ssrLoadModule, close };
    });
    const loading = loadCandidatePrivateOperation({ context, processRef, exit, createServerImpl });
    const observed = loading.then((operation) => ({ operation }), (error) => ({ error }));
    if (outcome === "cancel") {
      await vi.waitFor(() => expect(ssrLoadModule).toHaveBeenCalledTimes(2));
      processRef.emit("SIGTERM");
    }
    const result = await observed;
    if (outcome === "success") {
      expect(result.operation).toMatchObject({ method: route.method, path: route.path, operationId: route.operationId });
    } else {
      expect(result.error.message).toMatch(/fixture failure|no installed private|cancelled/);
    }
    expect(close).toHaveBeenCalledTimes(outcome === "open-failure" ? 0 : 1);
    expect(existsSync(cacheDir)).toBe(false);
    expect(readdirSync(path.dirname(cacheDir))).toEqual([]);
    expect(processRef.listenerCount("SIGINT") + processRef.listenerCount("SIGTERM")).toBe(0);
    expect(exit.mock.calls).toEqual(outcome === "cancel" ? [[143]] : []);
    expect(ssrLoadModule.mock.calls.flat()).toEqual(outcome === "open-failure" ? [] : [path.join(context.generatedRoot, "http/ingress.ts"), path.join(context.generatedRoot, "browser/contract.ts")]);
  });

  test("contract source cancellation waits for opening before closing without loading modules", async () => {
    const { context } = applicationFixture({});
    mkdirSync(path.join(context.repoRoot, "packages"));
    const processRef = new EventEmitter();
    const exit = vi.fn();
    const ssrLoadModule = vi.fn();
    const close = vi.fn().mockResolvedValue(undefined);
    let opened;
    let cacheDir;
    const createServerImpl = (config) => {
      cacheDir = config.cacheDir;
      return new Promise((resolveOpened) => {
        opened = resolveOpened;
      });
    };
    const loading = loadCandidatePrivateOperation({ context, processRef, exit, createServerImpl });
    const observed = loading.catch((error) => error);
    processRef.emit("SIGINT");
    opened({ ssrLoadModule, close });
    await expect(observed).resolves.toMatchObject({ message: expect.stringMatching(/cancelled/) });
    expect(close).toHaveBeenCalledExactlyOnceWith();
    expect(ssrLoadModule).not.toHaveBeenCalled();
    expect(existsSync(cacheDir)).toBe(false);
    expect(exit).toHaveBeenCalledExactlyOnceWith(130);
  });

  test("bundler contract inspection reloads JSON without config, producer or artifact side effects", async () => {
    const fixture = applicationFixture({});
    const { context } = fixture;
    mkdirSync(path.join(context.repoRoot, "packages"));
    for (const directory of ["http", "browser"]) {
      mkdirSync(path.join(context.generatedRoot, directory), { recursive: true });
    }
    mkdirSync(path.join(context.appRoot, "server"));
    writeFileSync(path.join(context.repoRoot, "vite.config.mjs"), 'throw new Error("must not execute application Vite config");');
    writeFileSync(path.join(context.appRoot, "server/contracts.ts"), 'throw new Error("must not execute contract producer or procedures");');
    const route = { method: "POST", path: "/api/browser/operations/updateSelectedTeam", operationId: "updateSelectedTeam", transport: "rpc" };
    writeFileSync(path.join(context.generatedRoot, "http/ingress.ts"), `export const browserHttpRoutes = ${JSON.stringify([route])};`);
    writeFileSync(path.join(context.generatedRoot, "browser/contract.ts"), 'import policy from "./policy.json"; export const browserActionContract = { updateSelectedTeam: { "~orpc": { route: { operationId: "updateSelectedTeam" }, meta: policy } } };');
    const policyPath = path.join(context.generatedRoot, "browser/policy.json");
    writeFileSync(policyPath, JSON.stringify({ auth: "session", serverAction: "workspaces" }));
    emitNativeBuild(fixture);
    const before = createReleaseCandidate(candidateInput(fixture));
    const environment = { ...process.env };

    const operation = await loadCandidatePrivateOperation({ context });
    expect(operation).toMatchObject({ operationId: route.operationId, path: route.path });
    writeFileSync(policyPath, JSON.stringify({ auth: "none", serverAction: "workspaces" }));
    await expect(loadCandidatePrivateOperation({ context })).rejects.toThrow(/no installed private/);
    expect(readdirSync(path.join(context.cacheRoot, "release-contract"))).toEqual([]);
    expect(createReleaseCandidate(candidateInput(fixture))).toEqual(before);
    expect(process.env).toEqual(environment);
  }, 30_000);

  test("native Node contract adapter closes Vite on cancellation during opening", () => {
    const context = resolveApplicationContext();
    const root = mkdtempSync(path.join(tmpdir(), "release-contract-cancel-"));
    roots.push(root);
    const closedPath = path.join(root, "closed");
    const parent = path.join(context.cacheRoot, "release-contract");
    const before = existsSync(parent) ? readdirSync(parent).sort() : [];
    const source = [
      'import { writeFileSync } from "node:fs";',
      `import { createServer } from ${JSON.stringify(import.meta.resolve("vite"))};`,
      `import { resolveApplicationContext } from ${JSON.stringify(new URL("../application/context.mjs", import.meta.url).href)};`,
      `import { loadCandidatePrivateOperation } from ${JSON.stringify(new URL("./release-runtime.mjs", import.meta.url).href)};`,
      "await loadCandidatePrivateOperation({ context: resolveApplicationContext(), createServerImpl: async (config) => {",
      "const server = await createServer(config); const close = server.close.bind(server);",
      `server.close = async () => { await close(); writeFileSync(${JSON.stringify(closedPath)}, "closed"); };`,
      'const signalled = new Promise((resolveSignal) => { process.once("SIGTERM", resolveSignal); });',
      'process.kill(process.pid, "SIGTERM"); await signalled; return server; } });',
    ].join(" ");
    const child = spawnSync(process.execPath, ["--input-type=module", "--eval", source], { cwd: context.repoRoot, env: applicationEnvironment({ context }), encoding: "utf8", timeout: 15_000 });
    expect(child.stderr).toBe("");
    expect(child.status).toBe(143);
    expect(readFileSync(closedPath, "utf8")).toBe("closed");
    expect(readdirSync(parent).sort()).toEqual(before);
  }, 20_000);

  test("runs the built Worker with local-only overrides and no build step", () => {
    const args = candidateRuntimeArgs({ configPath: "/tmp/candidate/server/wrangler.json", origin: "http://127.0.0.1:5310", port: 5310, stateRoot: "/tmp/candidate/state" });
    expect(args).toEqual(expect.arrayContaining([
      "dev", "--local", "--config=/tmp/candidate/server/wrangler.json", "--persist-to=/tmp/candidate/state",
      "--var", "APP_TEST_MODE:false", "--var", "NEXT_PUBLIC_SITE_URL:http://127.0.0.1:5310",
    ]));
    expect(args.join(" ")).not.toContain(" build ");
    expect(args.join(" ")).not.toContain("vinext");
  });

  test("requires startup, worker readiness and both refusal controls", () => {
    const okReadiness = { status: 200, body: { ok: true } };
    expect(evaluateCandidateRuntime({ ready: { status: 200, body: { session: null } }, readiness: okReadiness, anonymous: { status: 401 }, foreignOrigin: { status: 403 } })).toEqual({ readyStatus: 200, readinessStatus: 200, anonymousStatus: 401, foreignOriginStatus: 403 });
    expect(() => evaluateCandidateRuntime({ ready: { status: 200, body: { session: {} } }, readiness: okReadiness, anonymous: { status: 401 }, foreignOrigin: { status: 403 } })).toThrow(/anonymous session/);
    expect(() => evaluateCandidateRuntime({ ready: { status: 200, body: { session: null } }, readiness: { status: 503, body: { ok: false } }, anonymous: { status: 401 }, foreignOrigin: { status: 403 } })).toThrow(/readiness probe/);
    expect(() => evaluateCandidateRuntime({ ready: { status: 200, body: { session: null } }, readiness: { status: 200, body: { ok: false } }, anonymous: { status: 401 }, foreignOrigin: { status: 403 } })).toThrow(/readiness probe/);
    expect(() => evaluateCandidateRuntime({ ready: { status: 200, body: { session: null } }, readiness: okReadiness, anonymous: { status: 200 }, foreignOrigin: { status: 403 } })).toThrow(/anonymous private/);
    expect(() => evaluateCandidateRuntime({ ready: { status: 200, body: { session: null } }, readiness: okReadiness, anonymous: { status: 401 }, foreignOrigin: { status: 200 } })).toThrow(/foreign-origin/);
  });

  test("SIGTERM cleans a TERM-resistant owned descendant before exiting", async () => {
    const descendantSource = [
      'const { createServer } = require("node:net");',
      "const server = createServer();",
      'server.listen(0, "127.0.0.1", () => process.stdout.write(String(server.address().port) + "\\n"));',
      'process.on("SIGTERM", () => {});',
      "setInterval(() => {}, 1000);",
    ].join(" ");
    const leaderSource = [
      'const { spawn } = require("node:child_process");',
      `const descendant = spawn(process.execPath, ["-e", ${JSON.stringify(descendantSource)}], { stdio: ["ignore", "pipe", "ignore"] });`,
      "descendant.stdout.pipe(process.stdout);",
      "setInterval(() => {}, 1000);",
    ].join(" ");
    const child = spawn(process.execPath, ["-e", leaderSource], { detached: true, stdio: ["ignore", "pipe", "ignore"] });
    const record = { child, closed: new Promise((resolveClosed) => {
      child.once("close", (code, signal) => resolveClosed({ code, signal }));
    }) };
    const portReady = new Promise((resolvePort, rejectPort) => {
      let output = "";
      child.stdout.setEncoding("utf8");
      child.stdout.on("data", (chunk) => {
        output += chunk;
        const value = Number(output.trim().split(/\s/, 1)[0]);
        if (Number.isInteger(value) && value > 0) {
          resolvePort(value);
        }
      });
      child.once("error", rejectPort);
    });
    const processRef = new EventEmitter();
    let resolveExit;
    const exited = new Promise((resolveResult) => {
      resolveExit = resolveResult;
    });
    const exit = vi.fn((code) => resolveExit(code));
    const lifetime = createCandidateProcessLifetime({ records: [record], processRef, exit });

    try {
      const port = await withTimeout({ promise: portReady, timeoutMs: 3_000 });
      expect(await isPortOpen(port)).toBe(true);
      processRef.emit("SIGTERM");
      await expect(withTimeout({ promise: exited, timeoutMs: 3_000 })).resolves.toBe(143);
      expect(exit).toHaveBeenCalledExactlyOnceWith(143);
      expect(await waitForPortState({ port, open: false })).toBe(true);
    } finally {
      lifetime.dispose();
      if (child.pid) {
        try {
          process.kill(-child.pid, "SIGKILL");
        } catch (error) {
          if (error.code !== "ESRCH") {
            throw error;
          }
        }
      }
      await withTimeout({ promise: record.closed, timeoutMs: 1_000 }).catch(() => {});
    }
  }, 8_000);

  test("command deadline kills a SIGTERM-resistant owned process", async () => {
    const runRoot = mkdtempSync(path.join(tmpdir(), "release-command-deadline-"));
    roots.push(runRoot);
    const records = [];
    const command = runCandidateCommand({
      name: "deadline fixture",
      command: process.execPath,
      args: ["-e", 'process.on("SIGTERM", () => {}); console.log("ready"); setInterval(() => {}, 1000);'],
      cwd: process.cwd(),
      env: process.env,
      records,
      runRoot,
      timeoutMs: 2_000,
      cleanupGraceMs: 100,
    });

    const startupDeadline = Date.now() + 1_500;
    while (!records[0]?.tail.includes("ready") && Date.now() < startupDeadline) {
      await new Promise((resolveDelay) => {
        setTimeout(resolveDelay, 20);
      });
    }
    expect(records[0]?.tail).toContain("ready");
    await expect(command).rejects.toThrow(/native command deadline/);
    expect(records).toHaveLength(1);
    expect(records[0].child.signalCode).toBe("SIGKILL");
    expect(records[0].child.exitCode).toBeNull();
  }, 6_000);

  test("selects only an installed private operation from the selected native contract", () => {
    const route = (operationId) => ({ method: "POST", path: `/api/browser/operations/${operationId}`, transport: "rpc", operationId });
    const policy = (operationId, auth) => ({ route: { operationId }, meta: { auth, serverAction: "workspaces" } });
    const selected = selectCandidatePrivateOperation({
      routes: [route("signOut"), route("updateSelectedTeam")],
      contract: { signOut: { "~orpc": policy("signOut", "none") }, updateSelectedTeam: { "~orpc": policy("updateSelectedTeam", "session") } },
    });
    expect(selected).toEqual({ method: "POST", path: "/api/browser/operations/updateSelectedTeam", operationId: "updateSelectedTeam" });
    expect(() => selectCandidatePrivateOperation({ routes: [route("notInstalled")], contract: {} })).toThrow(/no installed private/);
    expect(() => selectCandidatePrivateOperation({ routes: [route("signOut")], contract: { signOut: { "~orpc": policy("signOut", "none") } } })).toThrow(/no installed private/);
  });
});

describe("migration admission and purge target", () => {
  test("normal deployment does not silently repair leftover migration history", () => {
    const fixture = applicationFixture({});
    const applied = [{ success: true, results: [{ name: "0001/migration.sql" }] }];
    expect(verifyReleaseMigrations({ context: fixture.context, state: applied })).toEqual([]);
    expect(() => verifyReleaseMigrations({ context: fixture.context, state: [{ success: true, results: [] }] })).toThrow(/compatibility evidence/);
    expect(() => verifyReleaseMigrations({ context: fixture.context, state: [{ success: true, results: [{ name: "foreign.sql" }] }] })).toThrow(/absent/);
    expect(() => verifyReleaseMigrations({ context: fixture.context, state: [] })).toThrow(/Invalid/);
  });

  test("reviewed expansion is tied to exact SQL; partial success remains applied on a retry", () => {
    const fixture = applicationFixture({});
    const filename = path.join(fixture.context.appRoot, "release.json");
    const declaration = JSON.parse(readFileSync(filename, "utf8"));
    declaration.compatibleMigrations = [{ name: "0001/migration.sql", sha256: createHash("sha256").update(readFileSync(path.join(fixture.context.migrationRoot, "0001/migration.sql"))).digest("hex"), evidence: "Reviewed old/new Worker compatibility and D1 replay evidence" }];
    writeFileSync(filename, JSON.stringify(declaration));
    expect(verifyReleaseMigrations({ context: fixture.context, state: [{ success: true, results: [] }] })).toEqual(["0001/migration.sql"]);
    expect(verifyReleaseMigrations({ context: fixture.context, state: [{ success: true, results: [{ name: "0001/migration.sql" }] }] })).toEqual([]);
    writeFileSync(path.join(fixture.context.migrationRoot, "0001/migration.sql"), "DROP TABLE retained;");
    expect(() => verifyReleaseMigrations({ context: fixture.context, state: [{ success: true, results: [] }] })).toThrow(/exact reviewed/);
  });

  test("purges only the selected zone and surfaces provider failure", async () => {
    const fetchImpl = vi.fn().mockResolvedValue(new Response(JSON.stringify({ success: true }), { status: 200 }));
    await purgeReleaseCache({ accountId: "selected-account", apiToken: "fixture-token", siteUrl: "https://alpha.example.org", zoneId: "selected-zone", fetchImpl });
    expect(fetchImpl).toHaveBeenCalledExactlyOnceWith("https://api.cloudflare.com/client/v4/zones/selected-zone/purge_cache", expect.objectContaining({ method: "POST" }));
    fetchImpl.mockResolvedValueOnce(new Response(JSON.stringify({ success: false }), { status: 403 }));
    await expect(purgeReleaseCache({ apiToken: "fixture-token", siteUrl: "https://alpha.example.org", zoneId: "selected-zone", fetchImpl })).rejects.toThrow(/403/);
  });
});

function applicationFixture({ id = "alpha" }) {
  const root = mkdtempSync(path.join(tmpdir(), "application-release-"));
  roots.push(root);
  const app = path.join(root, "apps", id);
  mkdirSync(path.join(app, "host"), { recursive: true });
  mkdirSync(path.join(app, "db/migrations/0001"), { recursive: true });
  writeFileSync(path.join(app, "package.json"), JSON.stringify({ xsaas: { id, projectName: id, ports: { host: 4810 } } }));
  writeFileSync(path.join(app, "release.json"), JSON.stringify({ automatic: false, githubVariablePrefix: `XSAAS_${id.toUpperCase()}_`, migrationStrategy: "expand-before-deploy" }));
  const siteUrl = `https://${id}.example.org`;
  const config = { name: `${id}-worker`, account_id: "a".repeat(32), routes: [{ pattern: `${id}.example.org`, custom_domain: true }], assets: { directory: "../.build/host/client", binding: "ASSETS", not_found_handling: "none" }, vars: { APP_TEST_MODE: "false" }, d1_databases: [{ binding: "D1_DB", database_name: `${id}-db`, database_id: "11111111-2222-3333-4444-555555555555", migrations_dir: "../db/migrations", migrations_pattern: "../db/migrations/*/migration.sql" }] };
  writeFileSync(path.join(app, "host/wrangler.jsonc"), JSON.stringify(config));
  writeFileSync(path.join(app, "db/migrations/0001/migration.sql"), "CREATE TABLE owned (value TEXT);\n");
  return { context: resolveApplicationContext({ app: id, root }), config, siteUrl, variables: { [`XSAAS_${id.toUpperCase()}_CLOUDFLARE_ACCOUNT_ID`]: config.account_id } };
}

function candidateInput(fixture) {
  return { context: fixture.context, commit: COMMIT, siteUrl: fixture.siteUrl, publicSiteUrl: fixture.siteUrl, buildInputs: { NEXT_PUBLIC_SITE_URL: fixture.siteUrl } };
}

async function withTimeout({ promise, timeoutMs }) {
  let timer;
  try {
    return await Promise.race([
      promise,
      new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error(`Timed out after ${timeoutMs}ms.`)), timeoutMs);
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}

function isPortOpen(port) {
  return new Promise((resolvePort) => {
    const socket = createConnection({ host: "127.0.0.1", port });
    socket.once("connect", () => {
      socket.destroy();
      resolvePort(true);
    });
    socket.once("error", () => {
      socket.destroy();
      resolvePort(false);
    });
    socket.setTimeout(500, () => {
      socket.destroy();
      resolvePort(false);
    });
  });
}

async function waitForPortState({ port, open }) {
  const deadline = Date.now() + 1_500;
  while (Date.now() < deadline) {
    if (await isPortOpen(port) === open) {
      return true;
    }
    await new Promise((resolveDelay) => {
      setTimeout(resolveDelay, 25);
    });
  }
  return false;
}

function emitNativeBuild({ context, config, siteUrl }) {
  const server = path.join(context.hostOutputRoot, "server");
  const client = path.join(context.hostOutputRoot, "client");
  mkdirSync(server, { recursive: true });
  mkdirSync(client, { recursive: true });
  mkdirSync(path.join(context.hostRoot, ".wrangler/deploy"), { recursive: true });
  writeFileSync(path.join(server, "index.js"), `export default ${JSON.stringify(siteUrl)};`);
  writeFileSync(path.join(client, "asset.js"), "console.log('application asset');");
  const d1_databases = config.d1_databases?.map((entry) => ({
    ...entry,
    migrations_dir: path.relative(server, path.resolve(context.hostRoot, entry.migrations_dir ?? "migrations")),
    migrations_pattern: path.relative(server, path.resolve(context.hostRoot, entry.migrations_pattern ?? `${entry.migrations_dir ?? "migrations"}/*.sql`)),
  }));
  writeFileSync(path.join(server, "wrangler.json"), JSON.stringify({ ...config, d1_databases, main: "index.js", no_bundle: true, assets: { ...config.assets, directory: "../client" }, queues: { producers: [], consumers: [] } }));
  writeFileSync(path.join(context.hostRoot, ".wrangler/deploy/config.json"), JSON.stringify({ configPath: "../../../.build/host/server/wrangler.json", auxiliaryWorkers: [] }));
}
