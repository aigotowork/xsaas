/** @aiPurpose Keep native standalone runs isolated from application dev state and from production configuration. */
import { mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, test } from "vitest";
import { resolveHostDevelopmentRuntime } from "@xsaas/tooling/build/host-development-runtime.ts";

const INPUT_NAMES = ["XSAAS_DEV_STATE_ROOT", "CLOUDFLARE_VITE_WRANGLER_CONFIG_PATH"] as const;
let fixtureRoot: string;

beforeEach(() => {
  fixtureRoot = mkdtempSync(join(realpathSync(tmpdir()), "xsaas-host-development-"));
});

afterEach(() => {
  rmSync(fixtureRoot, { recursive: true, force: true });
});

describe("native development runtime selection", () => {
  test("keeps application defaults without development overrides", () => {
    const context = applicationContext("primary");
    expect(resolveHostDevelopmentRuntime({ context, command: "serve", environment: {} })).toEqual({
      configPath: context.wranglerConfigPath,
      stateRoot: context.localStateRoot,
    });
  });

  test("accepts a native run config and a state directory that does not exist yet", () => {
    const context = applicationContext("primary");
    const runRoot = join(context.cacheRoot, "standalone", "run");
    mkdirSync(runRoot, { recursive: true });
    const configPath = join(runRoot, "wrangler.json");
    writeFileSync(configPath, "{}");
    const stateRoot = join(runRoot, "wrangler-state");
    expect(resolveHostDevelopmentRuntime({ context, command: "serve", environment: {
      XSAAS_DEV_STATE_ROOT: stateRoot,
      CLOUDFLARE_VITE_WRANGLER_CONFIG_PATH: configPath,
    } })).toEqual({ configPath, stateRoot });
  });

  test.each([{ command: "build", isPreview: false }, { command: "serve", isPreview: true }] as const)(
    "ignores development inputs for $command with preview=$isPreview",
    ({ command, isPreview }) => {
      const context = applicationContext("primary");
      expect(resolveHostDevelopmentRuntime({ context, command, isPreview, environment: {
        XSAAS_DEV_STATE_ROOT: "../invalid-development-state",
        CLOUDFLARE_VITE_WRANGLER_CONFIG_PATH: "../invalid-development-config",
      } })).toEqual({ configPath: context.wranglerConfigPath, stateRoot: context.localStateRoot });
    },
  );

  test.each(INPUT_NAMES)("rejects empty, relative, cache-root and another application's %s", (name) => {
    const context = applicationContext("primary");
    const other = applicationContext("other");
    for (const value of ["", "standalone/run", context.cacheRoot, join(other.cacheRoot, "standalone", "run")]) {
      expect(() => resolveHostDevelopmentRuntime({ context, command: "serve", environment: { [name]: value } }))
        .toThrow("absolute strict descendant");
    }
  });

  test.each(INPUT_NAMES)("rejects an existing ancestor link that redirects %s into another application", (name) => {
    const context = applicationContext("primary");
    const other = applicationContext("other");
    const linkPath = join(context.cacheRoot, "redirect");
    symlinkSync(other.cacheRoot, linkPath, "dir");
    expect(() => resolveHostDevelopmentRuntime({ context, command: "serve", environment: {
      [name]: join(linkPath, "run", "new-path"),
    } })).toThrow("after resolving filesystem links");
  });

  test("rejects a redirected cache root before native persistence can enter it", () => {
    const context = applicationContext("primary");
    const other = applicationContext("other");
    rmSync(context.cacheRoot, { recursive: true });
    symlinkSync(other.cacheRoot, context.cacheRoot, "dir");
    expect(() => resolveHostDevelopmentRuntime({ context, command: "serve", environment: {
      XSAAS_DEV_STATE_ROOT: join(context.cacheRoot, "standalone", "run"),
    } })).toThrow("after resolving filesystem links");
  });

  test("rejects a dangling link instead of treating it as a new state directory", () => {
    const context = applicationContext("primary");
    const linkPath = join(context.cacheRoot, "dangling");
    symlinkSync(join(fixtureRoot, "missing-target"), linkPath, "dir");
    expect(() => resolveHostDevelopmentRuntime({ context, command: "serve", environment: {
      XSAAS_DEV_STATE_ROOT: join(linkPath, "state"),
    } })).toThrow();
  });
});

function applicationContext(id: string): Parameters<typeof resolveHostDevelopmentRuntime>[0]["context"] {
  const appRoot = join(fixtureRoot, "apps", id);
  const cacheRoot = join(appRoot, ".cache");
  mkdirSync(cacheRoot, { recursive: true });
  return { cacheRoot, localStateRoot: join(cacheRoot, "cloudflare"), wranglerConfigPath: join(appRoot, "host", "wrangler.jsonc") };
}
