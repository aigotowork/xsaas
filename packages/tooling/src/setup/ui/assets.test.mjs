import { existsSync } from "node:fs";
import { copyFile, mkdir, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { build } from "vite";
import { appAliases } from "../../application/context.mjs";
import { buildWizard } from "./assets.ts";
import { wizardBuildInputs } from "./build-inputs.mjs";

vi.mock("vite", () => ({ build: vi.fn() }));
vi.mock("@vitejs/plugin-react", () => ({ default: () => ({ name: "fixture-react" }) }));
vi.mock("../../application/context.mjs", () => ({ resolveApplicationContext: () => ({ id: "selected" }), appAliases: vi.fn() }));

const directories = [];
beforeEach(() => {
  vi.mocked(build).mockReset().mockResolvedValue(undefined);
  vi.mocked(appAliases).mockReset().mockReturnValue({ vite: [{ find: "@fixture", replacement: "/selected/source" }] });
});
afterEach(async () => {
  for (const directory of directories.splice(0)) {
    await rm(directory, { recursive: true, force: true });
  }
});

test("native wizard build consumes the shared exact HTML plan and retains selected aliases", async () => {
  const directory = await buildWizard();
  directories.push(directory);
  const inputs = wizardBuildInputs();
  expect(build).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({
    root: inputs.root, configFile: false, publicDir: false, envDir: directory, envPrefix: "SETUP_UI_PUBLIC_",
    resolve: { alias: [{ find: "@fixture", replacement: "/selected/source" }] },
    build: { outDir: directory, emptyOutDir: true, rollupOptions: { input: inputs.html } },
  }));
  expect(appAliases).toHaveBeenCalledWith({ id: "selected" });
  expect(existsSync(directory)).toBe(true);
});

test("failed native builds remove only their disposable output before rejecting", async () => {
  let output;
  vi.mocked(build).mockImplementation(async (options) => {
    output = options.build.outDir;
    expect(existsSync(output)).toBe(true);
    throw new Error("native build refused");
  });
  await expect(buildWizard()).rejects.toThrow("native build refused");
  expect(existsSync(output)).toBe(false);
});

test("input planning stays within each snapshot without loading builders or resolving an app", async () => {
  const root = await mkdtemp(path.join(tmpdir(), "wizard-input-snapshots-"));
  directories.push(root);
  const plans = [];
  for (const snapshot of ["base", "head"]) {
    const directory = path.join(root, snapshot, "packages/tooling/src/setup/ui");
    await mkdir(directory, { recursive: true });
    const target = path.join(directory, "build-inputs.mjs");
    await copyFile(fileURLToPath(new URL("./build-inputs.mjs", import.meta.url)), target);
    const { wizardBuildInputs: plan } = await import(pathToFileURL(target).href);
    const inputs = plan();
    expect(inputs).toEqual({ root: path.join(directory, "frontend"), html: path.join(directory, "frontend/index.html") });
    expect(existsSync(inputs.html)).toBe(false);
    plans.push(inputs);
  }
  expect(plans[0].root).not.toBe(plans[1].root);
  expect(build).not.toHaveBeenCalled();
  expect(appAliases).not.toHaveBeenCalled();
});
