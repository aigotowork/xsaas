/** @aiPurpose Pin development admission and production isolation from private Inspection installations. */
import { afterEach, expect, test, vi } from "vitest";
import { mkdir, mkdtemp, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { resolveApplicationContext } from "@xsaas/tooling/application/context.mjs";
import { inspectionPlugins } from "./vite.ts";

afterEach(() => vi.unstubAllEnvs());

test("production never resolves an explicitly unavailable toolchain or credential file", async () => {
  vi.stubEnv("INSPECTION_PLUGIN_ENTRY", "/unavailable/inspection/plugin.js");
  vi.stubEnv("INSPECTION_APP_CONFIG", "/unavailable/private/app.json");
  vi.stubEnv("INSPECTION_WORKBENCH_CONFIG", "/unavailable/private/workbench.json");
  for (const surface of ["app", "workbench"] as const) {
    await expect(inspectionPlugins({ command: "build", mode: "production", surface })).resolves.toEqual([]);
  }
});

test("an unset surface stays independent of the toolchain and other surface configuration", async () => {
  vi.stubEnv("INSPECTION_PLUGIN_ENTRY", "/unavailable/inspection/plugin.js");
  vi.stubEnv("INSPECTION_APP_CONFIG", "");
  vi.stubEnv("INSPECTION_WORKBENCH_CONFIG", "/unavailable/private/workbench.json");
  await expect(inspectionPlugins({ command: "serve", mode: "development", surface: "app" })).resolves.toEqual([]);
});

test("explicit relative private paths fail before importing the external plugin", async () => {
  vi.stubEnv("INSPECTION_PLUGIN_ENTRY", "/unavailable/inspection/plugin.js");
  vi.stubEnv("INSPECTION_APP_CONFIG", "./private/app.json");
  await expect(inspectionPlugins({ command: "serve", mode: "development", surface: "app" })).rejects.toThrow("absolute");
});

test("external installations work while local inputs and symlink aliases fail before plugin evaluation", async () => {
  const directory = await mkdtemp(path.join(tmpdir(), "inspection-external-inputs-"));
  try {
    const root = path.join(directory, "source");
    const external = path.join(directory, "external");
    await Promise.all([mkdir(root), mkdir(external)]);
    const plugin = path.join(external, "plugin.mjs");
    const config = path.join(external, "app.json");
    const localPlugin = path.join(root, "poison.mjs");
    const localConfig = path.join(root, "private.json");
    await Promise.all([
      writeFile(plugin, "export function createRemoteDevelopmentHost() { return {plugins: [{name: 'external-inspection-fixture'}]}; }"),
      writeFile(config, "{}"),
      writeFile(localPlugin, "throw new Error('local module must never evaluate');"),
      writeFile(localConfig, "{}"),
      symlink(localPlugin, path.join(external, "plugin-alias.mjs")),
      symlink(localConfig, path.join(external, "config-alias.json")),
      symlink(plugin, path.join(external, "external-package.mjs")),
    ]);
    const selected = resolveApplicationContext();
    const context = { ...selected, repoRoot: root, appRoot: path.join(root, "app"), hostRoot: root };
    const input = { command: "serve" as const, mode: "development", surface: "app" as const, context };
    for (const [entry, configuration] of [[localPlugin, config], [plugin, localConfig], [path.join(external, "plugin-alias.mjs"), config], [plugin, path.join(external, "config-alias.json")]]) {
      vi.stubEnv("INSPECTION_PLUGIN_ENTRY", entry);
      vi.stubEnv("INSPECTION_APP_CONFIG", configuration);
      await expect(inspectionPlugins(input)).rejects.toThrow("outside the repository");
    }
    vi.stubEnv("INSPECTION_APP_CONFIG", config);
    for (const entry of [plugin, path.join(external, "external-package.mjs")]) {
      vi.stubEnv("INSPECTION_PLUGIN_ENTRY", entry);
      await expect(inspectionPlugins(input)).resolves.toMatchObject([{ name: "external-inspection-fixture" }]);
    }
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});
