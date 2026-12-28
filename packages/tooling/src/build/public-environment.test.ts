import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { runInNewContext } from "node:vm";

import { build, createServer, type InlineConfig } from "vite";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

import { CONFIG_VARIABLE_DEFINITIONS } from "@xsaas/app/config/definitions.ts";
import { publicEnvironment } from "./public-environment.ts";

const PUBLIC_NAMES = CONFIG_VARIABLE_DEFINITIONS.filter(({ name }) => name.startsWith("NEXT_PUBLIC_")).map(({ name }) => name);
const directories = new Set<string>();

beforeEach(() => {
  for (const name of Object.keys(process.env)) {
    if (name.startsWith("NEXT_PUBLIC_")) {
      vi.stubEnv(name, undefined);
    }
  }
});

afterEach(() => {
  vi.unstubAllEnvs();
  for (const directory of directories) {
    rmSync(directory, { recursive: true, force: true });
  }
  directories.clear();
});

describe("selected SPA public environment", () => {
  test.each(["serve", "build"] as const)("%s reads the selected host mode and local precedence, excluding private inputs", async (command) => {
    const fixture = createFixture({
      files: {
        ".env": "NEXT_PUBLIC_SITE_URL=https://base.example.test\nNEXT_PUBLIC_FIXTURE_EXTRA=base\nPRIVATE_BUILD_TOKEN=file-secret\n",
        ".env.local": "NEXT_PUBLIC_FIXTURE_EXTRA=local\n",
        ".env.testing": "NEXT_PUBLIC_SITE_URL=https://mode.example.test\n",
        ".env.testing.local": "NEXT_PUBLIC_SITE_URL=https://mode-local.example.test\n",
      },
      extraNames: ["NEXT_PUBLIC_FIXTURE_EXTRA"],
    });
    writeFileSync(join(fixture.spaRoot, ".env.testing.local"), "NEXT_PUBLIC_SITE_URL=https://wrong-root.example.test\n");
    vi.stubEnv("PRIVATE_BUILD_TOKEN", "process-secret");

    const result = await transformFixture({ fixture, command });
    expect(result.values.public.NEXT_PUBLIC_SITE_URL).toBe("https://mode-local.example.test");
    expect(result.values.public.NEXT_PUBLIC_FIXTURE_EXTRA).toBe("local");
    expect(Object.keys(result.define).sort()).toEqual([...PUBLIC_NAMES, "NEXT_PUBLIC_FIXTURE_EXTRA"].map((name) => `process.env.${name}`).sort());
    expect(JSON.stringify(result.define)).not.toContain("PRIVATE_BUILD_TOKEN");
    expect(result.code).not.toContain("file-secret");
    expect(result.code).not.toContain("process-secret");
    expect(result.code).not.toContain("wrong-root");
  });

  test.each(["serve", "build"] as const)("%s preserves empty process overrides and safely quotes public values", async (command) => {
    const fixture = createFixture({
      files: { ".env.testing": "NEXT_PUBLIC_SITE_URL=https://file.example.test\nNEXT_PUBLIC_FIXTURE_EXTRA=file\n" },
      extraNames: ["NEXT_PUBLIC_FIXTURE_EXTRA", "NEXT_PUBLIC_FIXTURE_FROM_PROCESS"],
    });
    const value = '"; globalThis.injected = true; // \\ quoted\nnext line\u2028雪';
    vi.stubEnv("NEXT_PUBLIC_SITE_URL", "");
    vi.stubEnv("NEXT_PUBLIC_FIXTURE_EXTRA", value);
    vi.stubEnv("NEXT_PUBLIC_FIXTURE_FROM_PROCESS", "process-only");
    vi.stubEnv("NEXT_PUBLIC_INVALID.DOTTED", "dotted-sentinel");
    vi.stubEnv("NEXT_PUBLIC_INVALID-HYPHEN", "hyphen-sentinel");
    vi.stubEnv("PRIVATE_BUILD_TOKEN", "private-sentinel");

    const result = await transformFixture({ fixture, command });
    expect(result.values.public.NEXT_PUBLIC_SITE_URL).toBe("");
    expect(result.values.siteUrl).toBe("fixture-fallback");
    expect(result.values.public.NEXT_PUBLIC_FIXTURE_EXTRA).toBe(value);
    expect(result.values.public.NEXT_PUBLIC_FIXTURE_FROM_PROCESS).toBe("process-only");
    expect(result.define["process.env.NEXT_PUBLIC_SITE_URL"]).toBe('""');
    expect(result.define["process.env.NEXT_PUBLIC_FIXTURE_EXTRA"]).toBe(JSON.stringify(value));
    expect(Object.keys(result.define).sort()).toEqual([...PUBLIC_NAMES, "NEXT_PUBLIC_FIXTURE_EXTRA", "NEXT_PUBLIC_FIXTURE_FROM_PROCESS"].map((name) => `process.env.${name}`).sort());
    for (const sentinel of ["dotted-sentinel", "hyphen-sentinel", "private-sentinel"]) {
      expect(JSON.stringify(result.define)).not.toContain(sentinel);
      expect(result.code).not.toContain(sentinel);
    }
  });

  test.each(["serve", "build"] as const)("%s replaces absent declared public names and preserves fallback from an empty browser context", async (command) => {
    const fixture = createFixture({});
    const nativeNodeEnvironment = process.env.NODE_ENV;
    const result = await transformFixture({ fixture, command });

    expect(PUBLIC_NAMES.length).toBeGreaterThan(0);
    expect(result.values.public).toEqual(Object.fromEntries(PUBLIC_NAMES.map((name) => [name, undefined])));
    expect(result.values.siteUrl).toBe("fixture-fallback");
    expect(result.define).toEqual(Object.fromEntries(PUBLIC_NAMES.map((name) => [`process.env.${name}`, "undefined"])));
    expect(result.define).not.toHaveProperty("process");
    expect(result.define).not.toHaveProperty(["process.env"]);
    expect(result.define).not.toHaveProperty(["process.env.NODE_ENV"]);
    expect(process.env.NODE_ENV).toBe(nativeNodeEnvironment);
  });

  test("keeps two host selections and their modes isolated across successive transforms", async () => {
    const first = createFixture({
      files: {
        ".env.testing": "NEXT_PUBLIC_SITE_URL=https://first.example.test\nNEXT_PUBLIC_FIXTURE_EXTRA=first-only\n",
        ".env.production": "NEXT_PUBLIC_SITE_URL=https://first-production.example.test\nNEXT_PUBLIC_FIXTURE_EXTRA=production-only\n",
      },
      extraNames: ["NEXT_PUBLIC_FIXTURE_EXTRA"],
    });
    const second = createFixture({ files: { ".env.testing": "NEXT_PUBLIC_SITE_URL=https://second.example.test\n" } });

    const firstResult = await transformFixture({ fixture: first, command: "serve" });
    const secondResult = await transformFixture({ fixture: second, command: "build" });
    const productionResult = await transformFixture({ fixture: first, command: "build", mode: "production" });

    expect(firstResult.values.public.NEXT_PUBLIC_SITE_URL).toBe("https://first.example.test");
    expect(secondResult.values.public.NEXT_PUBLIC_SITE_URL).toBe("https://second.example.test");
    expect(secondResult.define).not.toHaveProperty(["process.env.NEXT_PUBLIC_FIXTURE_EXTRA"]);
    expect(secondResult.code).not.toContain("first-only");
    expect(productionResult.values.public.NEXT_PUBLIC_SITE_URL).toBe("https://first-production.example.test");
    expect(productionResult.values.public.NEXT_PUBLIC_FIXTURE_EXTRA).toBe("production-only");
    expect(process.env.NEXT_PUBLIC_SITE_URL).toBeUndefined();
    expect(process.env.NEXT_PUBLIC_FIXTURE_EXTRA).toBeUndefined();
  });
});

function createFixture({ files = {}, extraNames = [] }: { files?: Record<string, string>; extraNames?: string[] }): Fixture {
  const root = mkdtempSync(join(tmpdir(), "public-environment-"));
  directories.add(root);
  const hostRoot = join(root, "host");
  const spaRoot = join(root, "spa");
  mkdirSync(hostRoot);
  mkdirSync(spaRoot);
  for (const [name, contents] of Object.entries(files)) {
    writeFileSync(join(hostRoot, name), contents);
  }
  writeFileSync(join(spaRoot, "entry.js"), `globalThis.fixture = {
    public: {${[...PUBLIC_NAMES, ...extraNames].map((name) => `${JSON.stringify(name)}: process.env.${name}`).join(",")}},
    siteUrl: process.env.NEXT_PUBLIC_SITE_URL || "fixture-fallback",
    processType: typeof process,
  };`);
  return { root, hostRoot, spaRoot };
}

async function transformFixture({ fixture, command, mode = "testing" }: { fixture: Fixture; command: "serve" | "build"; mode?: string }) {
  let define: Record<string, unknown> = {};
  const config: InlineConfig = {
    configFile: false,
    root: fixture.spaRoot,
    publicDir: false,
    envDir: false,
    cacheDir: join(fixture.root, "cache"),
    mode,
    logLevel: "silent",
    plugins: [publicEnvironment({ context: { hostRoot: fixture.hostRoot } }), {
      name: "capture-public-defines",
      configResolved(resolved) {
        define = resolved.define ?? {};
      },
    }],
  };
  let code: string;
  if (command === "serve") {
    const server = await createServer({ ...config, server: { middlewareMode: true, watch: null }, optimizeDeps: { noDiscovery: true, include: [] } });
    try {
      const [environment, transformed] = await Promise.all([
        server.transformRequest("/@vite/env"),
        server.transformRequest("/entry.js"),
      ]);
      if (!environment || !transformed) {
        throw new Error("Native Vite did not transform its environment initializer and fixture entry");
      }
      // Native Vite initializes per-key dev defines in /@vite/env; builds replace expressions.
      code = `${environment.code}\n${transformed.code}`;
    } finally {
      await server.close();
    }
  } else {
    const result = await build({
      ...config,
      build: {
        write: false,
        minify: false,
        rolldownOptions: { input: join(fixture.spaRoot, "entry.js"), output: { format: "iife" } },
      },
    });
    if (Array.isArray(result) || !("output" in result)) {
      throw new Error("Expected one native fixture bundle");
    }
    const entry = result.output.find((output) => output.type === "chunk" && output.isEntry);
    if (entry?.type !== "chunk") {
      throw new Error("Native Vite did not emit the fixture entry");
    }
    code = entry.code;
  }
  const sandbox: { fixture?: FixtureValues; process?: { env: Record<string, string | undefined> } } = {};
  expect(sandbox).not.toHaveProperty("process");
  runInNewContext(code, sandbox);
  expect(sandbox).not.toHaveProperty("injected");
  if (!sandbox.fixture) {
    throw new Error("The transformed fixture did not execute");
  }
  if (command === "serve") {
    expect(sandbox.fixture.processType).toBe("object");
    expect(sandbox.process?.env).toEqual(sandbox.fixture.public);
  } else {
    expect(sandbox.fixture.processType).toBe("undefined");
    expect(sandbox).not.toHaveProperty("process");
  }
  return { code, define, values: sandbox.fixture };
}

interface Fixture {
  root: string;
  hostRoot: string;
  spaRoot: string;
}

interface FixtureValues {
  public: Record<string, string | undefined>;
  siteUrl: string;
  processType: string;
}
