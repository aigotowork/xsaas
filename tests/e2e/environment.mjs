import { spawn, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  appendFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { availableParallelism } from "node:os";
import { relative, resolve } from "node:path";
import { parseEnv } from "node:util";
import { resolveApplicationContext } from "@xsaas/tooling/application/context.mjs";
import { applicationEnvironment } from "@xsaas/tooling/application/launcher.mjs";
import { importNativePackage } from "../../scripts/checks/native-import.mjs";

const { readSiteBuildConfig } = await importNativePackage({ specifier: "@xsaas/tooling/build/site-build-config.ts" });

const application = resolveApplicationContext();
const projectRoot = application.repoRoot;
const appPrefix = relative(projectRoot, application.appRoot).replaceAll("\\", "/") + "/";
const tmpDir = resolve(application.cacheRoot, "e2e");
const stateDir = resolve(tmpDir, "wrangler-state");
const previewLogFile = resolve(tmpDir, "preview.log");
const buildLogFile = resolve(tmpDir, "build.log");
const buildFingerprintFile = resolve(tmpDir, "build-fingerprint.json");
// WebAuthn requires a domain RP ID; localhost is a trusted local browser origin.
const baseUrl = process.env.E2E_BASE_URL ?? `http://localhost:${application.ports.e2e ?? application.ports.host + 10000}`;
const publicSiteOrigin = new URL(baseUrl).origin;
const previewPort = new URL(baseUrl).port || "18788";
const buildCacheVersion = 5;
const appTestModeVar = "APP_TEST_MODE";
const promotionAdmissionsVar = "FEATURE_PROMOTION_ADMISSIONS_ENABLED";
// Cached D1 renders whose first, cold request is far slower than the test timeout, and which
// parallel test files would otherwise request at the same time on the same uncached key.
const cachedD1Routes = [
  { pathname: "/llms.txt", source: "src/app/llms.txt/route.ts" },
  { pathname: "/sitemap.xml", source: "src/app/sitemap.ts" },
].filter(({ source }) => existsSync(resolve(application.hostRoot, source))).map(({ pathname }) => pathname);
const publicBuildEnv = getPublicBuildEnv(process.env);
// Shared CI runners are often CPU-starved, so waits that pass locally time out there.
const ciTimeoutScale = 3;
const minE2EWorkers = 2;
const maxE2EWorkers = 4;
const buildInputExactFiles = [
  "package.json", "pnpm-lock.yaml", "pnpm-workspace.yaml", "tsconfig.json",
  ...[".env", ".env.example", ".env.local", ".env.production", ".env.production.local", ".env.test", "next-env.d.ts", "next.config.ts", "vite.config.ts", "worker-entrypoint.ts", "wrangler.jsonc"].map((file) => `${appPrefix}host/${file}`),
  `${appPrefix}package.json`, `${appPrefix}app.config.ts`,
];
const buildInputPathPrefixes = [appPrefix, "packages/"];
const ignoredBuildInputExactFiles = ["AGENTS.md", "README.md"];
// Test harnesses and engineering guidance do not enter the product bundle.
const ignoredBuildInputPathPrefixes = [`${appPrefix}tests/`, `${appPrefix}.build/`, `${appPrefix}.cache/`, `${appPrefix}host/.wrangler/`, "tests/", ".controller/", "docs/", ".agent-guides/", ".agents/", ".codex/"];
const buildPreparationScripts = ["i18n:generate", "generate:actions", "swagger:prepare"];
const buildInputExtensions = new Set([
  ".cjs",
  ".css",
  ".cts",
  ".html",
  ".js",
  ".json",
  ".jsonc",
  ".jsx",
  ".mjs",
  ".md",
  ".mdx",
  ".yaml",
  ".yml",
  ".mts",
  ".scss",
  ".sql",
  ".ts",
  ".tsx",
]);
const requiredBuildOutputs = [
  "client/.vite/manifest.json", "server/__vite_rsc_assets_manifest.js", "server/index.js",
  "server/ssr/__vite_rsc_assets_manifest.js", "server/ssr/index.js", "server/wrangler.json",
].map((file) => resolve(application.hostOutputRoot, file));

function getPublicBuildEnv(env) {
  return Object.fromEntries(
    Object.entries(env)
      .filter(([name, value]) => /^NEXT_PUBLIC_[A-Z0-9_]+$/.test(name) && typeof value === "string")
      .sort(([leftName], [rightName]) => leftName.localeCompare(rightName))
  );
}

function getE2EBuildEnv() {
  const { cmsEnabled, seoIndexingEnabled } = readSiteBuildConfig({ mode: "production", context: application });
  return {
    ...publicBuildEnv,
    XSAAS_APP: application.id,
    ...(process.env.PROMOTION_STRIPE_SANDBOX_RENEWAL === "1" ? {
      PROMOTION_STRIPE_SANDBOX_RENEWAL: "1",
      PROMOTION_STRIPE_SANDBOX_OPT_IN: process.env.PROMOTION_STRIPE_SANDBOX_OPT_IN,
      PROMOTION_STRIPE_SANDBOX_RENEWAL_AUTHORITY: process.env.PROMOTION_STRIPE_SANDBOX_RENEWAL_AUTHORITY,
      PROMOTION_STRIPE_SANDBOX_RUN_ID: process.env.PROMOTION_STRIPE_SANDBOX_RUN_ID,
      PROMOTION_STRIPE_SANDBOX_EXPECTED_ACCOUNT: process.env.PROMOTION_STRIPE_SANDBOX_EXPECTED_ACCOUNT,
      CLOUDFLARE_VITE_FORCE_LOCAL: "true",
    } : {}),
    NEXT_PUBLIC_SITE_URL: publicSiteOrigin,
    FEATURE_CMS_ENABLED: String(cmsEnabled),
    FEATURE_SEO_INDEXING_ENABLED: String(seoIndexingEnabled),
    // The Wrangler preview still runs with getE2ERuntimeEnv().
    NODE_ENV: "production",
  };
}

/** Multiplier for every e2e wait; E2E_TIMEOUT_SCALE overrides the CI and local defaults. */
function getE2ETimeoutScale() {
  const configuredScale = Number(process.env.E2E_TIMEOUT_SCALE);

  if (Number.isFinite(configuredScale) && configuredScale > 0) {
    return configuredScale;
  }

  return process.env.CI === "true" ? ciTimeoutScale : 1;
}

export function scaleE2ETimeout(timeoutMs) {
  return Math.round(timeoutMs * getE2ETimeoutScale());
}

/** Each worker drives its own Chromium, so a 2-CPU runner must not start 4 of them. */
export function getE2EMaxWorkers() {
  return Math.min(maxE2EWorkers, Math.max(minE2EWorkers, availableParallelism()));
}

export function getE2ERuntimeEnv() {
  const promotionAdmissions = process.env[promotionAdmissionsVar];
  return {
    [appTestModeVar]: "true",
    AUTH_SECRET: "e2e-auth-secret-for-isolated-local-preview-only-32",
    ...(promotionAdmissions === undefined ? {} : { [promotionAdmissionsVar]: promotionAdmissions }),
    E2E_BASE_URL: baseUrl,
    NEXT_PUBLIC_SITE_URL: publicSiteOrigin,
    E2E_PREVIEW_LOG_FILE: previewLogFile,
    NEXT_PUBLIC_TURNSTILE_SITE_KEY: "",
    TURNSTILE_SECRET_KEY: "",
  };
}

export function createE2EEnvironment({ runtimeEnvFile = application.envExamplePath } = {}) {
  const runtimeEnv = getE2ERuntimeEnv();
  const configuredEnv = runtimeEnvFile === application.envExamplePath ? {} : parseEnv(readFileSync(runtimeEnvFile, "utf8"));
  const previewSecrets = [configuredEnv.STRIPE_SECRET_KEY, configuredEnv.STRIPE_WEBHOOK_SECRET].filter(Boolean);
  let previewProcess;
  let previewLog = "";
  const previewOutputBuffers = { stdout: "", stderr: "" };
  const runningCommands = new Set();

  function log(message) {
    process.stdout.write(`[e2e] ${message}\n`);
  }

  function ensureTmpDirectory() {
    mkdirSync(tmpDir, { recursive: true });
  }

  function applyRuntimeEnv() {
    Object.assign(process.env, runtimeEnv);
  }

  function appendPreviewLog({ chunk, stream }) {
    previewOutputBuffers[stream] += chunk.toString();
    const lineEnd = previewOutputBuffers[stream].lastIndexOf("\n");
    if (lineEnd < 0) {
      return;
    }
    writePreviewLog(previewOutputBuffers[stream].slice(0, lineEnd + 1));
    previewOutputBuffers[stream] = previewOutputBuffers[stream].slice(lineEnd + 1);
  }

  function writePreviewLog(output) {
    let message = output;
    for (const secret of previewSecrets) {
      message = message.replaceAll(secret, "[redacted]");
    }
    previewLog = `${previewLog}${message}`.slice(-12_000);
    appendFileSync(previewLogFile, message);
  }

  function formatCommand(command, args) {
    return [command, ...args].join(" ");
  }

  function formatDuration(startedAt) {
    return `${((Date.now() - startedAt) / 1_000).toFixed(1)}s`;
  }

  function getSortedBuildFiles() {
    const gitFiles = [
      ...buildInputExactFiles,
      ...getGitFiles(["ls-files", "-z"]),
      ...getGitFiles(["ls-files", "--others", "--exclude-standard", "-z"]),
    ];

    return [...new Set(gitFiles.filter((file) => isBuildInputFile(file) && fileExists(file)))].sort();
  }

  function getGitFiles(args) {
    const output = runCommand("git", args, { quiet: true });

    if (!output) {
      return [];
    }

    return output.split("\0").filter(Boolean);
  }

  function isBuildInputFile(file) {
    if (isIgnoredBuildInputFile(file)) {
      return false;
    }

    return (
      buildInputExactFiles.includes(file) ||
      buildInputPathPrefixes.some((prefix) => file.startsWith(prefix)) ||
      (!file.startsWith("apps/") || file.startsWith(appPrefix)) && buildInputExtensions.has(getFileExtension(file))
    );
  }

  function fileExists(file) {
    return existsSync(resolve(projectRoot, file));
  }

  function isIgnoredBuildInputFile(file) {
    return (
      ignoredBuildInputExactFiles.includes(file) ||
      /(?:^|\/)(?:node_modules|dist|\.build|\.cache|\.wrangler|\.vinext)\//.test(file) ||
      ignoredBuildInputPathPrefixes.some((prefix) => file.startsWith(prefix)) ||
      /^vitest\.[^/]+\.config\.[cm]?[jt]s$/.test(file) ||
      /\.(test|spec)\.[cm]?[jt]sx?$/.test(file)
    );
  }

  function getFileExtension(file) {
    const extensionStart = file.lastIndexOf(".");

    return extensionStart >= 0 ? file.slice(extensionStart) : "";
  }

  function getBuildFingerprint(buildEnv) {
    const hash = createHash("sha256");

    hash.update(`e2e-build-cache:${buildCacheVersion}\n`);
    hash.update(`node:${process.version}\n`);

    for (const [name, value] of Object.entries(buildEnv).sort(([leftName], [rightName]) => {
      return leftName.localeCompare(rightName);
    })) {
      hash.update(`env:${name}:${value}\n`);
    }

    for (const file of getSortedBuildFiles()) {
      const absolutePath = resolve(projectRoot, file);
      const stats = statSync(absolutePath);

      hash.update(`file:${file}:${stats.size}\n`);
      hash.update(readFileSync(absolutePath));
      hash.update("\n");
    }

    return hash.digest("hex");
  }

  function getMissingRequiredBuildOutputs() {
    return requiredBuildOutputs.filter((file) => !existsSync(resolve(projectRoot, file)));
  }

  function readBuildFingerprint() {
    if (!existsSync(buildFingerprintFile)) {
      return undefined;
    }

    try {
      const stamp = JSON.parse(readFileSync(buildFingerprintFile, "utf8"));

      return typeof stamp.fingerprint === "string" ? stamp.fingerprint : undefined;
    } catch {
      return undefined;
    }
  }

  function writeBuildFingerprint(fingerprint) {
    writeFileSync(
      buildFingerprintFile,
      `${JSON.stringify(
        {
          fingerprint,
          version: buildCacheVersion,
          writtenAt: new Date().toISOString(),
        },
        null,
        2
      )}\n`
    );
  }

  function runCommand(command, args, options = {}) {
    const result = spawnSync(command, args, {
      cwd: options.cwd ?? projectRoot,
      encoding: "utf8",
      input: options.input,
      stdio: options.input ? ["pipe", "pipe", "pipe"] : ["ignore", "pipe", "pipe"],
      env: applicationEnvironment({ context: application, env: { ...process.env, ...options.env } }),
    });

    if (result.status === 0) {
      if (!options.quiet) {
        process.stdout.write(result.stdout ?? "");
        process.stderr.write(result.stderr ?? "");
      }

      return result.stdout?.trim() ?? "";
    }

    process.stdout.write(result.stdout ?? "");
    process.stderr.write(result.stderr ?? "");
    throw new Error(`Command failed: ${formatCommand(command, args)}`);
  }

  function runCommandAsync(command, args, options = {}) {
    return new Promise((resolveCommand, rejectCommand) => {
      let stdout = "";
      let stderr = "";
      const childProcess = spawn(command, args, {
        cwd: options.cwd ?? projectRoot,
        env: applicationEnvironment({ context: application, env: { ...process.env, ...options.env } }),
        stdio: ["pipe", "pipe", "pipe"],
      });

      runningCommands.add(childProcess);

      if (options.logFile) {
        for (const stream of [childProcess.stdout, childProcess.stderr]) {
          stream.on("data", (chunk) => appendFileSync(options.logFile, chunk));
        }
      }

      childProcess.stdout?.on("data", (chunk) => {
        const message = chunk.toString();
        stdout += message;

        if (!options.quiet) {
          process.stdout.write(message);
        }
      });

      childProcess.stderr?.on("data", (chunk) => {
        const message = chunk.toString();
        stderr += message;

        if (!options.quiet) {
          process.stderr.write(message);
        }
      });

      childProcess.once("error", (error) => {
        runningCommands.delete(childProcess);
        rejectCommand(error);
      });
      childProcess.once("close", (status) => {
        runningCommands.delete(childProcess);

        if (status === 0) {
          resolveCommand(stdout.trim());
          return;
        }

        if (options.quiet) {
          process.stdout.write(stdout);
          process.stderr.write(stderr);
        }

        rejectCommand(new Error(`Command failed: ${formatCommand(command, args)}`));
      });

      if (options.input) {
        childProcess.stdin.end(options.input);
      } else {
        childProcess.stdin.end();
      }
    });
  }

  async function waitForPreview() {
    const startedAt = Date.now();
    const timeoutMs = scaleE2ETimeout(45_000);
    let lastError;

    while (Date.now() - startedAt < timeoutMs) {
      if (previewProcess && previewProcess.exitCode !== null) {
        throw new Error(`Wrangler preview exited early.\n\n${previewLog}`);
      }

      try {
        const response = await fetch(baseUrl, { redirect: "manual" });

        if (response.status < 500) {
          return;
        }

        lastError = new Error(`Preview returned ${response.status}`);
      } catch (error) {
        lastError = error;
      }

      await new Promise((resolveDelay) => {
        setTimeout(resolveDelay, 1_000);
      });
    }

    throw new Error(
      `Timed out waiting for ${baseUrl}.\nLast error: ${String(lastError)}\n\n${previewLog}`
    );
  }

  async function warmCachedD1Routes() {
    for (const pathname of cachedD1Routes) {
      const response = await fetch(new URL(pathname, baseUrl));

      if (!response.ok) {
        throw new Error(`Failed to warm ${pathname}: HTTP ${response.status}\n\n${previewLog}`);
      }

      await response.arrayBuffer();
    }
  }

  function stopPreview() {
    if (!previewProcess?.pid || previewProcess.exitCode !== null) {
      return;
    }

    try {
      process.kill(-previewProcess.pid, "SIGTERM");
    } catch {
      previewProcess.kill("SIGTERM");
    }
  }

  function stopRunningCommands() {
    for (const childProcess of runningCommands) {
      childProcess.kill("SIGTERM");
    }
  }

  function stopAll() {
    stopRunningCommands();
    stopPreview();
  }

  function registerSignalHandlers() {
    process.once("SIGINT", () => {
      stopAll();
      process.exit(130);
    });

    process.once("SIGTERM", () => {
      stopAll();
      process.exit(143);
    });
  }

  async function prepareD1(dbName) {
    const startedAt = Date.now();
    log("Resetting isolated Wrangler/D1 state");
    rmSync(stateDir, { recursive: true, force: true });

    log("Applying D1 migrations");
    await runCommandAsync(
      "pnpm",
      [
        "wrangler",
        "--config",
        application.wranglerConfigPath,
        "d1",
        "migrations",
        "apply",
        dbName,
        "--local",
        "--persist-to",
        stateDir,
      ],
      { input: "yes\n", quiet: true }
    );

    log("Seeding D1");
    await runCommandAsync(
      "pnpm",
      [
        "wrangler",
        "--config",
        application.wranglerConfigPath,
        "d1",
        "execute",
        dbName,
        "--local",
        "--persist-to",
        stateDir,
        "--file",
        resolve(application.databaseRoot, "seed.sql"),
      ],
      { quiet: true }
    );

    log(`D1 ready (${formatDuration(startedAt)})`);
    const fixturePreparation = resolve(application.appRoot, "tests/fixtures/prepare.mjs");
    if (existsSync(fixturePreparation)) {
      await runCommandAsync(process.execPath, ["--conditions=react-server", fixturePreparation, "--state-root", stateDir], { quiet: true });
    }
  }

  async function buildPreview() {
    const startedAt = Date.now();
    const buildEnv = getE2EBuildEnv();
    const currentFingerprint = getBuildFingerprint(buildEnv);

    const missingOutputs = getMissingRequiredBuildOutputs();
    if (missingOutputs.length === 0 && readBuildFingerprint() === currentFingerprint) {
      log(`Reusing fresh Vinext preview build (${formatDuration(startedAt)} input check)`);
      return;
    }

    log(`Build cache miss: ${missingOutputs.length > 0 ? "required output missing" : "build inputs changed or stamp missing"}`);
    rmSync(buildFingerprintFile, { force: true });
    writeFileSync(buildLogFile, "");
    // Freeze canonical inputs before building; generators may change tracked sources.
    for (const script of buildPreparationScripts) {
      await runCommandAsync("node", ["packages/tooling/src/application/command.mjs", "--app", application.id, script], { env: buildEnv, quiet: true, logFile: buildLogFile });
    }
    await runCommandAsync("pnpm", ["exec", "vinext", "typegen"], { cwd: application.hostRoot, env: buildEnv, quiet: true, logFile: buildLogFile });
    const fingerprint = getBuildFingerprint(buildEnv);
    log(`Build inputs prepared (${formatDuration(startedAt)})`);
    log(`Building Vinext preview (full output: ${buildLogFile})`);
    await runCommandAsync("node", ["packages/tooling/src/application/command.mjs", "--app", application.id, "build"], { env: buildEnv, quiet: true, logFile: buildLogFile });
    const missingBuildOutputs = getMissingRequiredBuildOutputs();

    if (missingBuildOutputs.length > 0) {
      throw new Error(
        `Vinext preview build is missing required output files: ${missingBuildOutputs.join(", ")}`
      );
    }

    if (getBuildFingerprint(buildEnv) !== fingerprint) {
      throw new Error("Build inputs changed during Vinext build; use a stable workspace before retrying.");
    }
    writeBuildFingerprint(fingerprint);
    log(`Vinext preview built (${formatDuration(startedAt)})`);
  }

  async function startPreview() {
    log(`Starting Wrangler preview at ${baseUrl}`);
    previewProcess = spawn(
      "pnpm",
      [
        "wrangler",
        "dev",
        `--env-file=${runtimeEnvFile}`,
        "--local",
        `--config=${resolve(application.hostOutputRoot, "server/wrangler.json")}`,
        ...(process.env.PROMOTION_STRIPE_SANDBOX_OPT_IN === "1" && process.env.PROMOTION_STRIPE_SANDBOX_REFERRAL === "1" ? ["--test-scheduled"] : []),
        `--port=${previewPort}`,
        // Preserve browser Origin instead of inferring a production host from Worker routes.
        `--local-upstream=${new URL(baseUrl).host}`,
        `--persist-to=${stateDir}`,
        "--var",
        `${appTestModeVar}:true`,
        "--var",
        `NEXT_PUBLIC_SITE_URL:${runtimeEnv.NEXT_PUBLIC_SITE_URL}`,
        "--var",
        `AUTH_SECRET:${runtimeEnv.AUTH_SECRET}`,
        ...(runtimeEnv[promotionAdmissionsVar] === undefined ? [] : [
          "--var",
          `${promotionAdmissionsVar}:${runtimeEnv[promotionAdmissionsVar]}`,
        ]),
      ],
      {
        cwd: application.hostRoot,
        detached: true,
        env: {
          ...process.env,
          ...runtimeEnv,
          NODE_ENV: "production",
          // tests/e2e/local-wrangler-state.ts sends its SQL through the local explorer API.
          X_LOCAL_EXPLORER: "true",
          // The explorer sends a telemetry event per API call unless metrics are off.
          WRANGLER_SEND_METRICS: "false",
        },
        stdio: ["ignore", "pipe", "pipe"],
      }
    );

    if (process.env.PROMOTION_STRIPE_SANDBOX_OPT_IN === "1"
      && process.env.PROMOTION_STRIPE_SANDBOX_CHECKOUT_RECOVERY === "bootstrap") {
      const ownershipPath = process.env.PROMOTION_CHECKOUT_BOOTSTRAP_PROCESS_FILE;
      if (!ownershipPath || !previewProcess.pid) {
        throw new Error("sandbox_checkout_bootstrap_process_receipt_required");
      }
      writeFileSync(ownershipPath, JSON.stringify({ runId: process.env.PROMOTION_STRIPE_SANDBOX_RUN_ID,
        projectRoot, baseUrl, pid: previewProcess.pid }) + "\n", { mode: 0o600, flag: "wx" });
    }

    for (const stream of ["stdout", "stderr"]) {
      previewProcess[stream]?.on("data", (chunk) => appendPreviewLog({ chunk, stream }));
    }
    previewProcess.once("close", () => {
      for (const stream of ["stdout", "stderr"]) {
        writePreviewLog(previewOutputBuffers[stream]);
        previewOutputBuffers[stream] = "";
      }
    });

    await waitForPreview();
    await warmCachedD1Routes();
    log("Preview ready");
  }

  async function prepareAndStart() {
    ensureTmpDirectory();
    writeFileSync(previewLogFile, "");

    const setupStartedAt = Date.now();
    const dbName = runCommand("node", ["packages/tooling/src/operations/get-db-name.mjs"], { quiet: true });

    await Promise.all([prepareD1(dbName), buildPreview()]);
    applyRuntimeEnv();
    log(`E2E setup ready (${formatDuration(setupStartedAt)})`);
    await startPreview();
  }

  return {
    baseUrl,
    previewLogFile,
    projectRoot,
    runtimeEnv,
    stateDir,
    tmpDir,
    prepareAndStart,
    registerSignalHandlers,
    stopAll,
  };
}
