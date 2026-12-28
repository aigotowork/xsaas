/** @aiPurpose Protect custom-schema generation without rewriting an existing migration chain. */
import { spawnSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, expect, test } from "vitest";

const ZERO_ID = "00000000-0000-0000-0000-000000000000";
const CUSTOM_SCHEMA = readFileSync(new URL(import.meta.resolve("@xsaas/saas-server/modules/cms/storage/custom-schema.sql")), "utf8").trim();
const directories = [];

afterEach(() => {
  for (const directory of directories.splice(0)) {
    rmSync(directory, { recursive: true, force: true });
  }
});

test("new initial generation includes canonical FTS SQL exactly once", () => {
  const root = fixture({ prevId: ZERO_ID });
  expect(generate({ root }).status).toBe(0);
  expect(sql(root)).toBe(`SELECT 1;\n--> statement-breakpoint\n${CUSTOM_SCHEMA}\n`);
  expect(JSON.parse(readFileSync(join(root, "apps/fixture/db/arguments.json"), "utf8"))).toEqual(["generate", "--name", "next"]);
});

test("ordinary incremental generation preserves Drizzle SQL", () => {
  const root = fixture({ prevId: "prior-snapshot" });
  expect(generate({ root }).status).toBe(0);
  expect(sql(root)).toBe("SELECT 1;");
});

test("no-change generation never repairs existing initial history", () => {
  const root = fixture({ createMigration: false });
  writeMigration({ root, name: "existing", prevId: ZERO_ID, sql: "SELECT 2;" });
  expect(generate({ root }).status).toBe(0);
  expect(readFileSync(join(root, "apps/fixture/db/migrations/existing/migration.sql"), "utf8")).toBe("SELECT 2;");
  expect(existsSync(join(root, "apps/fixture/db/migrations/new"))).toBe(false);
});

test("failed generation retains the CLI exit code without appending SQL", () => {
  const root = fixture({ prevId: ZERO_ID, exitCode: 7 });
  expect(generate({ root }).status).toBe(7);
  expect(sql(root)).toBe("SELECT 1;");
});

test("explicit restoration adds custom SQL to one new incremental migration", () => {
  const root = fixture({ prevId: "prior-snapshot" });
  writeMigration({ root, name: "existing", prevId: ZERO_ID, sql: "SELECT 2;" });
  expect(generate({ root, args: ["--custom-schema"] }).status).toBe(0);
  expect(sql(root)).toContain(CUSTOM_SCHEMA);
  expect(readFileSync(join(root, "apps/fixture/db/migrations/existing/migration.sql"), "utf8")).toBe("SELECT 2;");
  expect(JSON.parse(readFileSync(join(root, "apps/fixture/db/arguments.json"), "utf8"))).toEqual(["generate", "--name", "next", "--custom"]);
});

test("refuses a duplicate restoration before invoking Drizzle", () => {
  const root = fixture({ prevId: "prior-snapshot" });
  writeMigration({ root, name: "existing", prevId: ZERO_ID, sql: CUSTOM_SCHEMA });
  const result = generate({ root, args: ["--custom-schema"] });
  expect(result.status).toBe(1);
  expect(result.stderr).toContain("already declared in migration history");
  expect(existsSync(join(root, "apps/fixture/db/arguments.json"))).toBe(false);
});

function fixture({ prevId = ZERO_ID, createMigration = true, exitCode = 0 } = {}) {
  const root = mkdtempSync(join(tmpdir(), "xsaas-database-generation-"));
  directories.push(root);
  for (const [file, content] of Object.entries({
    "package.json": '{"type":"module"}',
    "apps/fixture/package.json": '{"type":"module","xsaas":{"id":"fixture"}}',
    "apps/fixture/db/drizzle.config.ts": "export default {};",
    "node_modules/drizzle-kit/package.json": '{"main":"bin.cjs"}',
    "node_modules/drizzle-kit/bin.cjs": `const fs = require("node:fs");
fs.writeFileSync("arguments.json", JSON.stringify(process.argv.slice(2)));
if (${createMigration}) {
  fs.mkdirSync("migrations/new", { recursive: true });
  fs.writeFileSync("migrations/new/snapshot.json", JSON.stringify({ prevIds: [${JSON.stringify(prevId)}] }));
  fs.writeFileSync("migrations/new/migration.sql", "SELECT 1;");
}
process.exitCode = ${exitCode};`,
    "packages/saas-server/src/modules/cms/storage/custom-schema.sql": CUSTOM_SCHEMA,
  })) {
    const target = join(root, file);
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, content);
  }
  for (const [source, target] of [["./generate.mjs", "packages/tooling/src/database/generate.mjs"], ["../application/context.mjs", "packages/tooling/src/application/context.mjs"]]) {
    mkdirSync(dirname(join(root, target)), { recursive: true });
    copyFileSync(new URL(source, import.meta.url), join(root, target));
  }
  return root;
}

function generate({ root, args = [] }) {
  return spawnSync(process.execPath, [join(root, "packages/tooling/src/database/generate.mjs"), "next", ...args], { env: { ...process.env, XSAAS_APP: "fixture", XSAAS_WORKSPACE_ROOT: root, NODE_OPTIONS: "" }, encoding: "utf8", timeout: 10_000 });
}

function writeMigration({ root, name, prevId, sql: source }) {
  const directory = join(root, "apps/fixture/db/migrations", name);
  mkdirSync(directory, { recursive: true });
  writeFileSync(join(directory, "snapshot.json"), JSON.stringify({ prevIds: [prevId] }));
  writeFileSync(join(directory, "migration.sql"), source);
}

function sql(root) {
  return readFileSync(join(root, "apps/fixture/db/migrations/new/migration.sql"), "utf8");
}
