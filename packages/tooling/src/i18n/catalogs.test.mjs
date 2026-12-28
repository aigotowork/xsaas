import { resolveApplicationContext } from "../application/context.mjs";
/** Resource authoring and generated type contracts are checked independently of application builds. */
import { execFile } from "node:child_process";
import { mkdtemp, readFile, rm, stat, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import { describe, expect, test } from "vitest";
import { readCatalogs, writeCatalogs } from "./catalogs.mjs";
import { generateMessages } from "./generate.mjs";
import { applicationEnvironment } from "../application/launcher.mjs";

const APPLICATION = resolveApplicationContext();
const ROOT = APPLICATION.repoRoot;
const execute = promisify(execFile);

describe("authored catalog tooling", () => {
  test("round trips every locale, persists edits in their domain, and removes deleted domains", async () => {
    const root = await mkdtemp(path.join(os.tmpdir(), "i18n-catalogs-"));
    try {
      const catalogs = {
        en: { Client: { Common: { cancel: "Cancel" }, Auth: { SignIn: { title: "Sign in" } } } },
        disabled: { Client: { Common: { cancel: "Cancelar" }, Auth: { SignIn: { title: "Entrar" } } } },
      };
      await writeCatalogs({ root, catalogs });
      expect(await readCatalogs({ root })).toEqual(catalogs);
      const common = path.join(root, "messages/en/client/common.json");
      const previous = await readFile(common, "utf8");
      catalogs.en.Client.Auth.SignIn.title = "Continue";
      await writeCatalogs({ root, catalogs });
      expect(await readFile(common, "utf8")).toBe(previous);
      const edited = await readCatalogs({ root });
      expect(edited.en.Client.Auth.SignIn.title).toBe("Continue");
      delete edited.en.Client.Auth;
      await writeCatalogs({ root, catalogs: edited });
      expect((await readCatalogs({ root })).en.Client).not.toHaveProperty("Auth");
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  test("generates valid symbols for business identifiers and detects stale literals", async () => {
    const root = await mkdtemp(path.join(os.tmpdir(), "i18n-generation-"));
    try {
      const catalogs = { en: { Client: { Errors: { unexpected: "Try again" }, Common: { "plan-tiers": { title: "Plan {count, number}" } } } } };
      await writeCatalogs({ root, catalogs });
      await generateMessages({ root });
      const generated = await readFile(path.join(root, "generated/i18n/messages.ts"), "utf8");
      expect(generated).toContain("ClientCommonplan_2d_tiersMessages");
      expect(generated).not.toMatch(/import\s+[^;]+\.json/);
      await expect(generateMessages({ root, check: true })).resolves.toMatchObject({ locales: ["en"] });
      catalogs.en.Client.Common["plan-tiers"].title = "{count, number} plans";
      await writeCatalogs({ root, catalogs });
      await expect(generateMessages({ root, check: true })).rejects.toThrow("Stale generated i18n contracts");
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  test("checking absent generated contracts does not create the output directory", async () => {
    const root = await mkdtemp(path.join(os.tmpdir(), "i18n-readonly-"));
    try {
      await writeCatalogs({ root, catalogs: { en: { Client: { Errors: { unexpected: "Try again" } } } } });
      await expect(generateMessages({ root, check: true })).rejects.toThrow("Stale generated i18n contracts");
      await expect(stat(path.join(root, "generated/i18n"))).rejects.toMatchObject({ code: "ENOENT" });
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  test("generated ICU declarations reject missing, wrong and rich-tag arguments", async () => {
    const directory = await mkdtemp(path.join(os.tmpdir(), "i18n-types-"));
    try {
      const config = path.join(directory, "tsconfig.json");
      await writeFile(config, JSON.stringify({
        extends: path.join(APPLICATION.appRoot, "tsconfig.json"),
        compilerOptions: { incremental: false, typeRoots: [path.join(ROOT, "node_modules/@types")] },
        files: [path.join(ROOT, "packages/i18n/src/tests/messages.types.ts")],
        include: [],
      }));
      const result = await execute("pnpm", ["exec", "tsrs", "--project", config, "--noEmit"], { cwd: ROOT, env: applicationEnvironment({ context: APPLICATION }) }).catch((error) => {
        throw new Error(error.stdout || error.stderr || error.message);
      });
      expect(result.stdout).toBe("");
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
  }, 30000);

  test("generates a flat metadata union excluding interpolation, rich tags and incomplete pairs", async () => {
    const root = await mkdtemp(path.join(os.tmpdir(), "i18n-metadata-"));
    try {
      await writeCatalogs({ root, catalogs: { en: {
        Client: { Errors: { unexpected: "Try again" }, Common: {
          plain: { title: "Title", description: "Description" },
          interpolated: { title: "Title {name}", description: "Description" },
          richText: { title: "Title", description: "<link>Description</link>" },
          missing: { title: "Title" },
        } },
      } } });
      await generateMessages({ root });
      const declaration = await readFile(path.join(root, "generated/i18n/catalog.d.ts"), "utf8");
      const metadataType = declaration.slice(declaration.indexOf("export type StaticMetadataNamespace"));
      expect(metadataType).toContain('"Client.Common.plain"');
      expect(metadataType).not.toContain("interpolated");
      expect(metadataType).not.toContain('"Client.Common.richText"');
      expect(metadataType).not.toContain("missing");
      expect(metadataType).not.toContain("NestedValueOf");
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  test.each([
    { description: "ambiguous namespace boundaries", value: { A: { BC: { label: "First" } }, AB: { C: { label: "Second" } } }, paths: ["Client.A.BC", "Client.AB.C"] },
    { description: "encoded and authored escape sequences", value: { "a-b": { label: "First" }, a_2d_b: { label: "Second" } }, paths: ["Client.a-b", "Client.a_2d_b"] },
  ])("rejects generated identifiers with $description", async ({ value, paths }) => {
    const root = await mkdtemp(path.join(os.tmpdir(), "i18n-name-collision-"));
    try {
      await writeCatalogs({ root, catalogs: { en: { Client: { Errors: { unexpected: "Try again" }, ...value } } } });
      const error = await generateMessages({ root }).catch((failure) => failure);
      expect(error).toBeInstanceOf(Error);
      expect(error.message).toContain("collision");
      for (const namespace of paths) {
        expect(error.message).toContain(namespace);
      }
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  test("rejects resource file collisions before any catalog writes", async () => {
    const root = await mkdtemp(path.join(os.tmpdir(), "i18n-resource-collision-"));
    try {
      await expect(writeCatalogs({ root, catalogs: { en: { Client: {
        FooBar: { label: "First" },
        "foo-bar": { label: "Second" },
      } } } })).rejects.toThrow('Message resource path collision "client/foo-bar" between "Client.FooBar" and "Client.foo-bar"');
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  test("rejects invalid generated identifier starts", async () => {
    const root = await mkdtemp(path.join(os.tmpdir(), "i18n-invalid-identifier-"));
    try {
      await writeCatalogs({ root, catalogs: { en: { "123": { label: "Title" }, Client: { Errors: { unexpected: "Try again" } } } } });
      await expect(generateMessages({ root })).rejects.toThrow('Invalid generated interface "123Messages" for namespace "123"');
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  test.each([
    { key: "has", value: "Label" },
    { key: "format", value: "Label" },
    { key: "rich", value: "Label" },
    { key: "markup", value: "Label" },
    { key: "then", value: "Label" },
    { key: "raw", value: "Label {count, number}" },
    { key: "raw", value: { label: "Label" } },
  ])("rejects unsupported authored helper $key", async ({ key, value }) => {
    const root = await mkdtemp(path.join(os.tmpdir(), "i18n-reserved-key-"));
    try {
      await writeCatalogs({ root, catalogs: { en: { Client: { Errors: { unexpected: "Try again" }, Common: { [key]: value } } } } });
      await expect(generateMessages({ root })).rejects.toThrow(`Reserved message helper at "Client.Common.${key}"`);
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });
});
