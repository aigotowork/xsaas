import path from "node:path";
import { afterEach, beforeEach, expect, test, vi } from "vitest";

const application = vi.hoisted(() => {
  const repoRoot = process.cwd();
  const appRoot = `${repoRoot}/apps/fixture`;
  return {
    id: "fixture", repoRoot, appRoot, hostRoot: `${appRoot}/host`,
    databaseRoot: `${appRoot}/db`, cacheRoot: `${appRoot}/.cache`,
    hostOutputRoot: `${appRoot}/.build/host`, envExamplePath: `${appRoot}/host/.env.example`,
    wranglerConfigPath: `${appRoot}/host/wrangler.jsonc`, ports: { host: 4310 },
  };
});
vi.mock("../application/context.mjs", () => ({ resolveApplicationContext: () => application }));

function isBuildCommand(args) {
  return args[0] === "packages/tooling/src/application/command.mjs" && args[3] === "build";
}

const state = vi.hoisted(() => ({
  built: false, cacheFiles: [], cacheBodies: {}, cacheStamp: undefined,
  missingOutputs: [], onPrepare: undefined, onTypegen: undefined, onBuild: undefined, failingScript: undefined,
}));

vi.mock("node:child_process", async () => {
  const { EventEmitter } = await import("node:events");
  return {
    spawnSync: vi.fn((command, args) => ({ status: 0, stdout: command === "node" ? "test-db"
      : command === "git" && !args.includes("--others") ? state.cacheFiles.join("\0") : "" })),
    spawn: vi.fn((_command, args) => {
      const child = Object.assign(new EventEmitter(), {
        stdout: new EventEmitter(), stderr: new EventEmitter(), exitCode: null,
        stdin: { end: () => queueMicrotask(() => {
          if (args[0] === "packages/tooling/src/application/command.mjs" && args[3] !== "build") {
            state.onPrepare?.(args[3]);
          }
          if (args[0] === "exec" && args[1] === "vinext" && args[2] === "typegen") {
            state.onTypegen?.();
          }
          if (isBuildCommand(args)) {
            state.built = true;
            state.onBuild?.();
          }
          child.emit("close", args.includes(state.failingScript) ? 1 : 0);
        }) },
        kill: vi.fn(),
      });
      return child;
    }),
  };
});
vi.mock("node:fs", async (importOriginal) => ({
  ...await importOriginal(),
  appendFileSync: vi.fn(),
  existsSync: vi.fn((file) => {
    if (String(file).endsWith("build-fingerprint.json")) {
      return state.cacheStamp !== undefined;
    }
    if (String(file).includes("/.build/host/")) {
      return state.built && !state.missingOutputs.some((path) => String(file).endsWith(path));
    }
    return Object.keys(state.cacheBodies).some((path) => String(file).endsWith(path));
  }),
  mkdirSync: vi.fn(),
  statSync: vi.fn((file) => ({ size: state.cacheFiles.find((path) => String(file).endsWith(path))?.length ?? 0 })),
  readFileSync: vi.fn((file) => {
    if (String(file).endsWith("build-fingerprint.json")) {
      return state.cacheStamp;
    }
    const path = Object.keys(state.cacheBodies).find((path) => String(file).endsWith(path));
    return path ? state.cacheBodies[path] : "{}";
  }),
  rmSync: vi.fn((file) => {
    if (String(file).endsWith("build-fingerprint.json")) {
      state.cacheStamp = undefined;
    }
  }),
  writeFileSync: vi.fn((file, body) => {
    if (String(file).endsWith("build-fingerprint.json")) {
      state.cacheStamp = String(body);
    }
  }),
}));
const nativeSiteConfig = vi.hoisted(() => ({
  readSiteBuildConfig: vi.fn(() => ({ cmsEnabled: true, seoIndexingEnabled: false })),
}));
vi.mock("../../../../scripts/checks/native-import.mjs", () => ({
  importNativePackage: vi.fn(async ({ specifier }) => {
    if (specifier !== "@xsaas/tooling/build/site-build-config.ts") {
      throw new Error(`Unexpected native fixture import: ${specifier}`);
    }
    return nativeSiteConfig;
  }),
}));

beforeEach(() => {
  vi.resetModules();
  vi.clearAllMocks();
  state.built = false;
  state.cacheFiles = [];
  state.cacheBodies = {};
  state.cacheStamp = undefined;
  state.missingOutputs = [];
  state.onPrepare = undefined;
  state.onTypegen = undefined;
  state.onBuild = undefined;
  state.failingScript = undefined;
  vi.stubEnv("E2E_BASE_URL", "http://127.0.0.1:18443/");
  vi.stubEnv("FEATURE_PROMOTION_ADMISSIONS_ENABLED", "false");
  vi.stubGlobal("fetch", vi.fn(async () => new Response("ok")));
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

test.each([undefined, "http://localhost:19443/", "http://127.0.0.1:18443/"])(
  "uses a WebAuthn domain by default and preserves explicit browser URL %s",
  async (requestedBaseUrl) => {
    vi.stubEnv("E2E_BASE_URL", requestedBaseUrl);
    const { getE2ERuntimeEnv } = await import("../../../../tests/e2e/environment.mjs");
    const runtime = getE2ERuntimeEnv();
    if (requestedBaseUrl === undefined) {
      expect(new URL(runtime.E2E_BASE_URL).hostname).toBe("localhost");
    } else {
      expect(runtime.E2E_BASE_URL).toBe(requestedBaseUrl);
    }
    expect(runtime.NEXT_PUBLIC_SITE_URL).toBe(new URL(runtime.E2E_BASE_URL).origin);
  },
);

test.each([undefined, "", "https://deployment.example.test"])(
  "keeps the E2E build and Worker on the browser origin with inherited site URL %s",
  async (inheritedOrigin) => {
    vi.stubEnv("NEXT_PUBLIC_SITE_URL", inheritedOrigin);
    const { spawn } = await import("node:child_process");
    const { importNativePackage } = await import("../../../../scripts/checks/native-import.mjs");
    const { createE2EEnvironment, getE2ERuntimeEnv } = await import("../../../../tests/e2e/environment.mjs");
    const runtime = getE2ERuntimeEnv();
    for (const key of Object.keys(runtime)) {
      vi.stubEnv(key, process.env[key]);
    }
    const origin = new URL(runtime.E2E_BASE_URL).origin;
    const environment = createE2EEnvironment();
    try {
      await environment.prepareAndStart();
      const build = spawn.mock.calls.find(([, args]) => isBuildCommand(args));
      const preview = spawn.mock.calls.find(([, args]) => args[0] === "wrangler" && args[1] === "dev");
      expect(build).toBeDefined();
      expect(preview).toBeDefined();
      expect(importNativePackage).toHaveBeenCalledWith({ specifier: "@xsaas/tooling/build/site-build-config.ts" });
      expect(nativeSiteConfig.readSiteBuildConfig).toHaveBeenCalledWith({ mode: "production", context: application });
      expect(build[2].env.NEXT_PUBLIC_SITE_URL).toBe(origin);
      expect(build[2].env.FEATURE_CMS_ENABLED).toBe("true");
      expect(build[2].env.FEATURE_SEO_INDEXING_ENABLED).toBe("false");
      expect(runtime.NEXT_PUBLIC_SITE_URL).toBe(origin);
      expect(process.env.NEXT_PUBLIC_SITE_URL).toBe(origin);
      expect(preview[2].env.NEXT_PUBLIC_SITE_URL).toBe(origin);
      expect(preview[1]).toContain(`NEXT_PUBLIC_SITE_URL:${origin}`);
      expect(preview[1][preview[1].indexOf(`NEXT_PUBLIC_SITE_URL:${origin}`) - 1]).toBe("--var");
      expect(preview[1]).toContain(`--local-upstream=${new URL(origin).host}`);
      expect(preview[1]).toContain(`--env-file=${application.envExamplePath}`);
      expect(preview[1]).toContain(`--config=${path.join(application.hostOutputRoot, "server/wrangler.json")}`);
      expect(preview[1]).toContain("FEATURE_PROMOTION_ADMISSIONS_ENABLED:false");
    } finally {
      environment.stopAll();
    }
  },
);

// A retained build may ignore working records, but must follow deployable content and code changes.
test.each([
  { changedPath: ".controller/promotion/verification/controller.md", builds: 1 },
  { changedPath: "docs/promotion/verification/README.md", builds: 1 },
  { changedPath: "tests/integration/promotion-scenarios.test.ts", builds: 1 },
  { changedPath: "tests/fixtures/promotion.ts", builds: 1 },
  { changedPath: "packages/saas-server/src/modules/promotion/claims/policy.test.ts", builds: 1 },
  { changedPath: "packages/tooling/src/commands/e2e-environment.test.mjs", builds: 1 },
  { changedPath: ".agent-guides/local/AGENTS.md", builds: 1 },
  { changedPath: "AGENTS.md", builds: 1 },
  { changedPath: "apps/other/host/src/page.tsx", builds: 1 },
  { changedPath: "apps/fixture/.cache/generated.ts", builds: 1 },
  { changedPath: "packages/ui/dist/generated.ts", builds: 1 },
  { changedPath: "README.md", builds: 1 },
  { changedPath: "vitest.integration.config.ts", builds: 1 },
  { changedPath: "apps/fixture/content/guides/start.md", builds: 2 },
  { changedPath: "apps/fixture/content/guides/test.md", builds: 2 },
  { changedPath: "handbook/start.md", builds: 2 },
  { changedPath: "apps/fixture/host/src/app/[locale]/_components/runtime/theme.provider.tsx", builds: 2 },
  { changedPath: "apps/fixture/db/migrations/0001_promotion.sql", builds: 2 },
  { changedPath: "packages/tooling/src/build/content/build.ts", builds: 2 },
  { changedPath: "packages/tooling/src/codegen/generate-server-actions.mjs", builds: 2 },
  { changedPath: "apps/fixture/host/wrangler.jsonc", builds: 2 },
  { changedPath: "pnpm-lock.yaml", builds: 2 },
  { changedPath: "package.json", builds: 2 },
  { changedPath: "apps/fixture/host/.env.production", builds: 2 },
  { changedPath: "apps/fixture/public/logo.svg", builds: 2 },
])("retained E2E build follows input ownership for $changedPath", async ({ changedPath, builds }) => {
  state.cacheFiles = [changedPath];
  state.cacheBodies[changedPath] = "original";
  const { spawn } = await import("node:child_process");
  const { createE2EEnvironment } = await import("../../../../tests/e2e/environment.mjs");
  for (const body of ["original", "changed"]) {
    state.cacheBodies[changedPath] = body;
    const environment = createE2EEnvironment();
    try {
      await environment.prepareAndStart();
    } finally {
      environment.stopAll();
    }
  }
  expect(spawn.mock.calls.filter(([, args]) => isBuildCommand(args))).toHaveLength(builds);
});

async function runEnvironment() {
  const { createE2EEnvironment } = await import("../../../../tests/e2e/environment.mjs");
  const environment = createE2EEnvironment();
  try {
    await environment.prepareAndStart();
  } finally {
    environment.stopAll();
  }
}

test("normalizes generated inputs before freezing a reusable build", async () => {
  const generated = "apps/fixture/generated/actions/promotion.ts";
  state.cacheFiles = [generated];
  state.cacheBodies[generated] = "stale generated actions";
  state.onPrepare = (script) => {
    if (script === "generate:actions") {
      state.cacheBodies[generated] = "canonical actions";
    }
  };
  await runEnvironment();
  await runEnvironment();
  const { spawn } = await import("node:child_process");
  expect(spawn.mock.calls.filter(([, args]) => isBuildCommand(args))).toHaveLength(1);
  expect(spawn.mock.calls.filter(([, args]) => args[0] === "packages/tooling/src/application/command.mjs" && args[3] !== "build").map(([, args]) => args[3]))
    .toEqual(["i18n:generate", "generate:actions", "swagger:prepare"]);
  // Reusing code must still reset and seed D1 and start a new preview.
  expect(spawn.mock.calls.filter(([, args]) => args.includes("apply"))).toHaveLength(2);
  expect(spawn.mock.calls.filter(([, args]) => args.includes("execute"))).toHaveLength(2);
  expect(spawn.mock.calls.filter(([, args]) => args[1] === "dev")).toHaveLength(2);
});

test("prepares missing native route metadata before freezing the first build", async () => {
  const generated = "apps/fixture/host/next-env.d.ts";
  const generate = () => { state.cacheBodies[generated] = "native route references"; };
  state.onTypegen = generate;
  state.onBuild = generate;
  await runEnvironment();
  expect(state.cacheStamp).toBeDefined();
  await runEnvironment();
  const { spawn } = await import("node:child_process");
  expect(spawn.mock.calls.filter(([, args]) => isBuildCommand(args))).toHaveLength(1);
});

test("rejects inputs changing during build and does not certify the mixed artifact", async () => {
  const source = "packages/saas-server/src/modules/promotion/policy.ts";
  state.cacheFiles = [source];
  state.cacheBodies[source] = "original";
  state.onBuild = () => { state.cacheBodies[source] = "concurrently changed"; };
  await expect(runEnvironment()).rejects.toThrow("Build inputs changed during Vinext build");
  expect(state.cacheStamp).toBeUndefined();
  state.onBuild = undefined;
  await runEnvironment();
  expect(state.cacheStamp).toBeDefined();
});

test.each(["build", "generate:actions", "typegen"])("a failed %s cannot retain the old build stamp", async (script) => {
  state.cacheFiles = ["packages/saas-server/src/modules/promotion/policy.ts"];
  state.cacheBodies[state.cacheFiles[0]] = "original";
  await runEnvironment();
  state.cacheBodies[state.cacheFiles[0]] = "changed";
  state.failingScript = script;
  await expect(runEnvironment()).rejects.toThrow("Command failed");
  expect(state.cacheStamp).toBeUndefined();
});

test("a missing required output forces rebuilding even with a matching stamp", async () => {
  await runEnvironment();
  state.built = false;
  await runEnvironment();
  const { spawn } = await import("node:child_process");
  expect(spawn.mock.calls.filter(([, args]) => isBuildCommand(args))).toHaveLength(2);
});

test("a build missing its SSR output is rejected without a fresh stamp", async () => {
  state.missingOutputs = [".build/host/server/ssr/index.js"];
  await expect(runEnvironment()).rejects.toThrow("missing required output files");
  expect(state.cacheStamp).toBeUndefined();
});

test.each(["changed", "deleted", "added"])("product file %s invalidates the stamp", async (change) => {
  const source = "packages/saas-server/src/modules/promotion/policy.ts";
  state.cacheFiles = change === "added" ? [] : [source];
  state.cacheBodies[source] = "original";
  await runEnvironment();
  state.cacheFiles = change === "deleted" ? [] : [source];
  if (change === "deleted") {
    delete state.cacheBodies[source];
  } else {
    state.cacheBodies[source] = "changed";
  }
  await runEnvironment();
  const { spawn } = await import("node:child_process");
  expect(spawn.mock.calls.filter(([, args]) => isBuildCommand(args))).toHaveLength(2);
});

test("a changed public build environment invalidates the stamp", async () => {
  vi.stubEnv("NEXT_PUBLIC_TURNSTILE_SITE_KEY", "first");
  await runEnvironment();
  vi.stubEnv("NEXT_PUBLIC_TURNSTILE_SITE_KEY", "second");
  vi.resetModules();
  await runEnvironment();
  const { spawn } = await import("node:child_process");
  expect(spawn.mock.calls.filter(([, args]) => isBuildCommand(args))).toHaveLength(2);
});

test("gitignored production env files still invalidate the stamp", async () => {
  // No git listing: local environment overrides are intentionally untracked.
  state.cacheBodies["apps/fixture/host/.env.production.local"] = "NEXT_PUBLIC_TURNSTILE_SITE_KEY=first";
  await runEnvironment();
  state.cacheBodies["apps/fixture/host/.env.production.local"] = "NEXT_PUBLIC_TURNSTILE_SITE_KEY=second";
  await runEnvironment();
  const { spawn } = await import("node:child_process");
  expect(spawn.mock.calls.filter(([, args]) => isBuildCommand(args))).toHaveLength(2);
});

test.each(["not-json", '{"version":3}', '{"fingerprint":"old-version"}'])("unusable cache stamp %s rebuilds", async (stamp) => {
  state.built = true;
  state.cacheStamp = stamp;
  await runEnvironment();
  const { spawn } = await import("node:child_process");
  expect(spawn.mock.calls.filter(([, args]) => isBuildCommand(args))).toHaveLength(1);
});
