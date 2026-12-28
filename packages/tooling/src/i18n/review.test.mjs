import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, expect, test } from "vitest";

import { runReview } from "./review.mjs";

const roots = [];

afterEach(async () => {
  await Promise.all(roots.splice(0).map((root) => rm(root, { recursive: true, force: true })));
});

async function fixture() {
  const root = await mkdtemp(join(tmpdir(), "i18n-review-"));
  roots.push(root);
  await mkdir(join(root, "messages"), { recursive: true });
  await saveCatalog({ root, locale: "en", text: "Save changes" });
  await saveCatalog({ root, locale: "es", text: "Guardar cambios" });
  await saveCatalog({ root, locale: "zh", text: "保存更改" });
  return { root, statePath: join(root, "messages/review-state.json") };
}

async function saveCatalog({ root, locale, text }) {
  const directory = join(root, "messages", locale);
  await mkdir(directory, { recursive: true });
  await writeFile(join(directory, "common.json"), JSON.stringify({ Common: { save: text } }));
}

test("help and usage errors do not need catalogs or create state", async () => {
  const root = join(tmpdir(), "i18n-review-missing-repository");
  expect(await runReview({ root, args: ["--help"] })).toMatchObject({ exitCode: 0, output: expect.stringContaining("check") });
  expect(await runReview({ root, args: ["check", "--help", "--key", "Common.save"] })).toMatchObject({ exitCode: 0 });
  await expect(runReview({ root, args: ["invented"] })).rejects.toThrow("Choose check");
  await expect(runReview({ root, args: ["invented", "--help"] })).rejects.toThrow("Choose check");
  await expect(runReview({ root, args: ["check", "--key", "Common.save"] })).rejects.toThrow("not supported");
  await expect(runReview({ root, args: ["--unknown"] })).rejects.toThrow();
});

test("missing baseline is actionable; explicit import cannot overwrite an existing ledger", async () => {
  const { root, statePath } = await fixture();
  expect(await runReview({ root, args: [] })).toMatchObject({ exitCode: 1, output: expect.stringContaining("baseline --reason") });
  await expect(readFile(statePath)).rejects.toMatchObject({ code: "ENOENT" });
  await expect(runReview({ root, args: ["baseline"] })).rejects.toThrow("--reason");
  expect(await runReview({ root, args: ["baseline", "--reason", "Imported test catalogs; no human approval claimed"] })).toMatchObject({ exitCode: 0 });
  const original = await readFile(statePath, "utf8");
  expect(JSON.parse(original).baseline.kind).toBe("imported");
  await expect(runReview({ root, args: ["baseline", "--reason", "Replace baseline"] })).rejects.toThrow("Baseline already exists");
  expect(await readFile(statePath, "utf8")).toBe(original);
  expect(await runReview({ root, args: ["check"] })).toMatchObject({ exitCode: 0 });
  expect(await readFile(statePath, "utf8")).toBe(original);
  await Promise.all(["en", "es", "zh"].map((locale) => rm(join(root, "messages", locale), { recursive: true })));
  await expect(runReview({ root, args: ["baseline", "--reason", "Replace baseline"] })).rejects.toThrow("Baseline already exists");
  expect(await readFile(statePath, "utf8")).toBe(original);
});

test("CLI check is read-only and selected reviews leave other locales pending", async () => {
  const { root, statePath } = await fixture();
  await runReview({ root, args: ["baseline", "--reason", "Imported CLI fixture"] });
  const original = await readFile(statePath, "utf8");
  await saveCatalog({ root, locale: "en", text: "Publish changes" });
  await saveCatalog({ root, locale: "es", text: "Publicar cambios" });
  expect(await runReview({ root, args: [] })).toMatchObject({ exitCode: 1, output: expect.stringContaining("source differs") });
  expect(await readFile(statePath, "utf8")).toBe(original);
  expect(await runReview({ root, args: ["accept", "--key", "Common.save", "--locale", "es"] })).toMatchObject({ exitCode: 0, output: expect.stringContaining("1 remaining") });
  expect(await runReview({ root, args: ["check"] })).toMatchObject({ exitCode: 1, output: expect.stringContaining("(zh)") });
  await saveCatalog({ root, locale: "zh", text: "发布更改" });
  await runReview({ root, args: ["accept", "--key", "Common.save", "--locale", "zh"] });
  expect(await runReview({ root, args: [] })).toMatchObject({ exitCode: 0 });
});

test("CLI correction needs a reason and writes a reviewable acknowledgment without catalog changes", async () => {
  const { root, statePath } = await fixture();
  await runReview({ root, args: ["baseline", "--reason", "Imported CLI fixture"] });
  await saveCatalog({ root, locale: "en", text: "Save changes." });
  const original = await readFile(statePath, "utf8");
  await expect(runReview({ root, args: ["correction", "--key", "Common.save"] })).rejects.toThrow("--reason");
  expect(await readFile(statePath, "utf8")).toBe(original);
  await runReview({ root, args: ["correction", "--key", "Common.save", "--reason", "Sentence punctuation only; meaning unchanged"] });
  expect(await runReview({ root, args: [] })).toMatchObject({ exitCode: 0 });
  expect(JSON.parse(await readFile(statePath, "utf8")).entries["Common.save"].corrections).toMatchObject([{ from: "Save changes", to: "Save changes.", reason: "Sentence punctuation only; meaning unchanged" }]);
  const translated = JSON.parse(await readFile(join(root, "messages/es/common.json"), "utf8"));
  expect(translated.Common.save).toBe("Guardar cambios");
});

test("a rejected multi-key command leaves the ledger untouched", async () => {
  const { root, statePath } = await fixture();
  await runReview({ root, args: ["baseline", "--reason", "Imported CLI fixture"] });
  const original = await readFile(statePath, "utf8");
  await saveCatalog({ root, locale: "en", text: "Save changes." });
  await expect(runReview({ root, args: ["correction", "--key", "Common.save", "--key", "Common.missing", "--reason", "Punctuation only"] })).rejects.toThrow("Unknown source key");
  expect(await readFile(statePath, "utf8")).toBe(original);
});

test("CLI cleanup removes only deleted records and leaves new keys pending", async () => {
  const { root, statePath } = await fixture();
  await runReview({ root, args: ["baseline", "--reason", "Imported cleanup fixture"] });
  for (const locale of ["en", "es", "zh"]) {
    await writeFile(join(root, "messages", locale, "common.json"), JSON.stringify({ Common: { cancel: "Cancel" } }));
  }
  expect(await runReview({ root, args: ["cleanup", "--key", "Common.save"] })).toEqual({
    exitCode: 0,
    output: "cleanup: saved review state. 1 remaining review problem(s); run check for details.",
  });
  expect(JSON.parse(await readFile(statePath, "utf8")).entries).toEqual({});
  expect(await runReview({ root, args: ["check"] })).toMatchObject({ exitCode: 1, output: expect.stringContaining("Common.cancel: new source key") });
});
