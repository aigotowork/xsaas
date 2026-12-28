import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, relative } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { loadConfigFromFile, runnerImport } from "vite";
import { afterAll, beforeAll, expect, test } from "vitest";
import { checkApplication } from "./application.mjs";

const application = checkApplication();
const configuration = fileURLToPath(new URL("../../vitest.application.config.ts", import.meta.url));
const helper = new URL("./native-import.mjs", import.meta.url).href;
const marker = "native-async-config";
let directory;
let loaded;
let importAfterClose;

beforeAll(async () => {
  directory = await mkdtemp(join(tmpdir(), "native-config-import-"));
  const facade = join(directory, "facade.mjs");
  await Promise.all([
    writeFile(facade, `export { importNativePackage as default } from ${JSON.stringify(helper)};\n`),
    writeFile(join(directory, "async.mjs"), `export const marker = await Promise.resolve(${JSON.stringify(marker)});\n`),
  ]);
  const { module } = await runnerImport(facade);
  importAfterClose = module.default;
  loaded = await loadConfigFromFile({ command: "serve", mode: "test" }, configuration, application.repoRoot, "silent", undefined, "runner");
});

afterAll(async () => {
  if (directory) {
    await rm(directory, { recursive: true, force: true });
  }
});

test("the actual selected consumer config loads its native content plugin and retains nonempty discovery", () => {
  const app = relative(application.repoRoot, application.appRoot).replaceAll("\\", "/");
  expect(loaded).not.toBeNull();
  expect(loaded.config.plugins).toEqual(expect.arrayContaining([expect.objectContaining({ name: "mdx" })]));
  expect(loaded.config.test.include).toEqual([
    `${app}/**/*.test.{ts,tsx,mjs,mts}`,
    "tests/unit/application-composition.test.mjs",
    "tests/unit/browser-composition.test.mjs",
  ]);
  expect(loaded.config.test.passWithNoTests).toBe(false);
});

test("Node imports asynchronous ESM after the exposing Vite runner closes and retains cache and missing-module errors", async () => {
  const specifier = pathToFileURL(join(directory, "async.mjs")).href;
  const first = await importAfterClose({ specifier });
  expect(first.marker).toBe(marker);
  expect(await importAfterClose({ specifier })).toBe(first);
  await expect(importAfterClose({ specifier: pathToFileURL(join(directory, "missing.mjs")).href })).rejects.toMatchObject({ code: "ERR_MODULE_NOT_FOUND" });
});
