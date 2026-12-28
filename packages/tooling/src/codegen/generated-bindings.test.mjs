import { mkdtemp, mkdir, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, expect, test } from "vitest";
import { generatesGatewayBindings, writeGeneratedBindings } from "./generated-bindings.mjs";

const notice = "/** @generated native context fixture */";
const fixtures = [];

afterEach(async () => {
  for (const root of fixtures.splice(0)) {
    await rm(root, { recursive: true, force: true });
  }
});

test("reconciles removed domain leaves and preserves unrelated composition source", async () => {
  const fixture = await workspace();
  const first = new Map([
    [fixture.file("composition/contexts/public/domain-0.ts"), `${notice}\nexport const first = 1;\n`],
    [fixture.file("composition/contexts/admin/domain-0.ts"), `${notice}\nexport const admin = 2;\n`],
    [fixture.file("composition/contexts/browser/domain-0.ts"), `${notice}\nexport const browser = 2;\n`],
    [fixture.file("composition/contexts/browser-rpc/domain-1.ts"), `${notice}\nexport const rpc = 3;\n`],
  ]);
  await writeGeneratedBindings({ ...fixture, sources: first });
  const handwritten = fixture.file("composition/handwritten.ts");
  await writeFile(handwritten, "export const keep = true;\n");
  const next = new Map([[fixture.file("composition/contexts/public/domain-0.ts"), `${notice}\nexport const changed = 4;\n`]]);
  await writeGeneratedBindings({ ...fixture, sources: next });
  expect(await readFile(handwritten, "utf8")).toBe("export const keep = true;\n");
  expect(await readdir(fixture.file("composition/contexts/admin"))).toEqual([]);
  expect(await readdir(fixture.file("composition/contexts/browser"))).toEqual([]);
  expect(await readdir(fixture.file("composition/contexts/browser-rpc"))).toEqual([]);
  await expect(writeGeneratedBindings({ ...fixture, sources: next, check: true })).resolves.toBeUndefined();
});

test.each(["public", "admin"])("missing and changed %s checks never write and obsolete checks never delete", async (surface) => {
  const fixture = await workspace();
  const target = fixture.file(`composition/contexts/${surface}/domain-0.ts`);
  const sources = new Map([[target, `${notice}\nexport const value = 1;\n`]]);
  await expect(writeGeneratedBindings({ ...fixture, sources, check: true })).rejects.toThrow("Stale contract binding");
  await expect(readFile(target)).rejects.toMatchObject({ code: "ENOENT" });
  await expect(readdir(fixture.generatedRoot)).rejects.toMatchObject({ code: "ENOENT" });
  await writeGeneratedBindings({ ...fixture, sources });
  const before = await readFile(target, "utf8");
  await expect(writeGeneratedBindings({ ...fixture, sources: new Map([[target, `${notice}\nchanged`]]), check: true })).rejects.toThrow("Stale contract binding");
  await expect(writeGeneratedBindings({ ...fixture, sources: new Map(), check: true })).rejects.toThrow("Obsolete generated binding");
  expect(await readFile(target, "utf8")).toBe(before);
});

test.each(["admin", "browser"].flatMap((surface) => ["notes.ts", "domain-0.ts", "nested"].map((name) => ({ surface, name }))))("refuses unexpected reserved $surface/$name before changing other outputs", async ({ surface, name }) => {
  const fixture = await workspace();
  const unexpected = fixture.file(`composition/contexts/${surface}/${name}`);
  await mkdir(path.dirname(unexpected), { recursive: true });
  if (name === "nested") {
    await mkdir(unexpected);
  } else {
    await writeFile(unexpected, "// handwritten\n");
  }
  const target = fixture.file("actions/new.ts");
  for (const check of [true, false]) {
    await expect(writeGeneratedBindings({ ...fixture, check, sources: new Map([[target, "new output"]]) })).rejects.toThrow("Unexpected file in generated context namespace");
    await expect(readFile(target)).rejects.toMatchObject({ code: "ENOENT" });
  }
  expect(await readdir(path.dirname(unexpected))).toEqual([name]);
});

test("keeps the existing action and browser obsolete-file cleanup scope", async () => {
  const fixture = await workspace();
  for (const name of ["actions/old.ts", "browser/old.ts", "browser/keep.json"]) {
    await mkdir(path.dirname(fixture.file(name)), { recursive: true });
    await writeFile(fixture.file(name), "old");
  }
  await writeGeneratedBindings({ ...fixture, sources: new Map() });
  expect(await readdir(fixture.file("actions"))).toEqual([]);
  expect(await readdir(fixture.file("browser"))).toEqual(["keep.json"]);
});

test.each([true, false])("a late invalid context leaf prevents every earlier output mutation (check=%s)", async (check) => {
  const fixture = await workspace();
  const existing = new Map([
    [fixture.file("actions/current.ts"), "original action\n"],
    [fixture.file("actions/obsolete.ts"), "obsolete action\n"],
    [fixture.file("composition/contexts/public/domain-0.ts"), `${notice}\nexport const original = 1;\n`],
  ]);
  await writeGeneratedBindings({ ...fixture, sources: existing });
  const unexpected = fixture.file("composition/contexts/browser-rpc/domain-0.ts");
  await mkdir(path.dirname(unexpected), { recursive: true });
  await writeFile(unexpected, "// handwritten\n");
  existing.set(unexpected, "// handwritten\n");
  const added = fixture.file("actions/new.ts");
  const next = new Map([
    [fixture.file("actions/current.ts"), "changed action\n"],
    [added, "new action\n"],
  ]);
  await expect(writeGeneratedBindings({ ...fixture, sources: next, check })).rejects.toThrow(
    `Unexpected file in generated context namespace: ${path.join("composition", "contexts", "browser-rpc", "domain-0.ts")}`,
  );
  for (const [target, source] of existing) {
    expect(await readFile(target, "utf8")).toBe(source);
  }
  await expect(readFile(added)).rejects.toMatchObject({ code: "ENOENT" });
});

test("obsolete checks preserve lexical and namespace order without deleting any candidate", async () => {
  const fixture = await workspace();
  const order = [
    "actions/a.ts", "actions/z.ts", "browser/a.ts", "browser/z.ts",
    "composition/contexts/public/domain-10.ts", "composition/contexts/public/domain-2.ts",
    "composition/contexts/admin/domain-0.ts",
    "composition/contexts/browser/domain-0.ts", "composition/contexts/browser-rpc/domain-0.ts",
  ];
  const existing = new Map([...order].reverse().map((name) => [fixture.file(name), `${notice}\n// ${name}\n`]));
  await writeGeneratedBindings({ ...fixture, sources: existing });
  const selected = new Map();
  for (const name of order) {
    await expect(writeGeneratedBindings({ ...fixture, sources: selected, check: true })).rejects.toThrow(
      `Obsolete generated binding: ${path.relative(fixture.generatedRoot, fixture.file(name))}; run pnpm generate:actions.`,
    );
    selected.set(fixture.file(name), existing.get(fixture.file(name)));
  }
  for (const [target, source] of existing) {
    expect(await readFile(target, "utf8")).toBe(source);
  }
  await expect(writeGeneratedBindings({ ...fixture, sources: selected, check: true })).resolves.toBeUndefined();
});

test("browser composition refuses machine domains and treats empty gateway domains independently", () => {
  const empty = { publicDomains: {}, adminDomains: {} };
  expect(generatesGatewayBindings({ httpComposition: "gateway", ...empty })).toBe(true);
  expect(generatesGatewayBindings({ httpComposition: "browser", ...empty })).toBe(false);
  for (const surface of ["publicDomains", "adminDomains"]) {
    expect(() => generatesGatewayBindings({ httpComposition: "browser", ...empty, [surface]: { machine: {} } }))
      .toThrow("cannot select public or admin HTTP domains");
  }
});

test("browser generation detects obsolete native gateway artifacts without touching live browser bindings", async () => {
  const fixture = await workspace();
  const old = fixture.file("http/ingress.ts");
  const browser = fixture.file("http/browser-rpc-routes.ts");
  const source = `${notice}\nexport const routes = [];\n`;
  await writeGeneratedBindings({ ...fixture, sources: new Map([[old, source], [browser, source]]) });
  const next = new Map([[browser, source]]);
  await expect(writeGeneratedBindings({ ...fixture, sources: next, check: true })).rejects.toThrow("Obsolete generated binding");
  expect(await readFile(old, "utf8")).toBe(source);
  await writeGeneratedBindings({ ...fixture, sources: next });
  await expect(readFile(old)).rejects.toMatchObject({ code: "ENOENT" });
  expect(await readFile(browser, "utf8")).toBe(source);
});

async function workspace() {
  const root = await mkdtemp(path.join(tmpdir(), "context-bindings-"));
  fixtures.push(root);
  const generatedRoot = path.join(root, "generated");
  return { root, generatedRoot, notice, check: false, file: (name) => path.join(generatedRoot, name) };
}
