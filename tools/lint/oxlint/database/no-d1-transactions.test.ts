/** @aiPurpose Exercise D1 transaction governance through the installed Oxlint TypeScript parser and scope manager. */
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, relative, resolve } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const IMPORT = 'import { getDB, getReadReplicaDB } from "@xsaas/saas-cloudflare/database/index.ts";';
const CASES: TransactionCase[] = [
  { name: "direct", source: `${IMPORT} getDB().transaction(work);`, errors: 1 },
  { name: "replica", source: `${IMPORT} const db = getReadReplicaDB(); db.transaction(work);`, errors: 1 },
  { name: "await", source: `${IMPORT} (await getDB()).transaction(work);`, errors: 1 },
  { name: "local-alias", source: `${IMPORT} const db = getDB(); const other = db; other.transaction(work);`, errors: 1 },
  { name: "factory-alias", source: `${IMPORT} const load = getDB; const db = load(); db.transaction(work);`, errors: 1 },
  { name: "renamed-import", source: 'import { getDB as open } from "@xsaas/saas-cloudflare/database/index.ts"; open().transaction(work);', errors: 1 },
  { name: "namespace", source: 'import * as database from "@xsaas/saas-cloudflare/database/index.ts"; database.getDB().transaction(work);', errors: 1 },
  { name: "driver", source: 'import { drizzle } from "drizzle-orm/d1"; const db = drizzle(binding); db.transaction(work);', errors: 1 },
  { name: "driver-namespace", source: 'import * as d1 from "drizzle-orm/d1"; d1.drizzle(binding).transaction(work);', errors: 1 },
  { name: "driver-renamed", source: 'import { drizzle as connect } from "drizzle-orm/d1"; connect(binding).transaction(work);', errors: 1 },
  { name: "constant-property", source: `${IMPORT} getDB()["transaction"](work);`, errors: 1 },
  { name: "optional", source: `${IMPORT} const db = getDB(); db?.transaction?.(work);`, errors: 1 },
  { name: "assertion", source: `${IMPORT} (getDB() as Database).transaction(work);`, errors: 1 },
  { name: "satisfies", source: `${IMPORT} (getDB() satisfies Database).transaction(work);`, errors: 1 },
  { name: "non-null", source: `${IMPORT} getDB()!.transaction(work);`, errors: 1 },
  { name: "closure", source: `${IMPORT} const db = getDB(); function workLater() { return db.transaction(work); }`, errors: 1 },
  { name: "index-import", source: 'import { getDB } from "@xsaas/saas-cloudflare/database/index.ts"; getDB().transaction(work);', errors: 1 },
  { name: "batch", source: `${IMPORT} const db = getDB(); db.batch([one, two]); db.$client.batch([one, two]);`, errors: 0 },
  { name: "third-party", source: 'import { getDB } from "another-library"; getDB().transaction(work);', errors: 0 },
  { name: "postgres", source: 'import { drizzle } from "drizzle-orm/node-postgres"; drizzle(binding).transaction(work);', errors: 0 },
  { name: "sqlite", source: 'import { drizzle } from "drizzle-orm/better-sqlite3"; drizzle(binding).transaction(work);', errors: 0 },
  { name: "factory-shadow", source: `${IMPORT} function run(getDB: Factory) { getDB().transaction(work); }`, errors: 0 },
  { name: "receiver-shadow", source: `${IMPORT} const db = getDB(); function run(db: OtherDatabase) { db.transaction(work); }`, errors: 0 },
  { name: "namespace-shadow", source: 'import * as d1 from "drizzle-orm/d1"; function run(d1: Other) { d1.drizzle(binding).transaction(work); }', errors: 0 },
  { name: "mixed-shadow", source: `${IMPORT} const db = getDB(); function run(db: OtherDatabase) { db.transaction(work); } db.transaction(work);`, errors: 1 },
  { name: "unrelated-delete", source: 'const client = other(); client.delete(key); client.transaction(work);', errors: 0 },
  { name: "local-factory", source: 'function getDB() { return other(); } getDB().transaction(work);', errors: 0 },
  { name: "mutable", source: `${IMPORT} let db = getDB(); db = other(); db.transaction(work);`, errors: 0 },
  { name: "injected", source: `${IMPORT} function run(db: ReturnType<typeof getDB>) { db.transaction(work); }`, errors: 0 },
  { name: "unknown-factory", source: `${IMPORT} const db = load(); db.transaction(work);`, errors: 0 },
  { name: "dynamic-property", source: `${IMPORT} getDB()[method](work);`, errors: 0 },
  { name: "type-only", source: 'import type { getDB } from "@xsaas/saas-cloudflare/database/index.ts"; getDB().transaction(work);', errors: 0 },
  { name: "inline-type-only", source: 'import { type getDB } from "@xsaas/saas-cloudflare/database/index.ts"; getDB().transaction(work);', errors: 0 },
  { name: "cycle", source: 'const a = b; const b = a; a.transaction(work);', errors: 0 },
  { name: "comment", source: `${IMPORT} // getDB().transaction(work);`, errors: 0 },
];

describe("D1 transactions against parsed TypeScript", () => {
  let directory: string;
  let diagnostics: Diagnostic[];
  let exitCode: number | null;

  beforeAll(() => {
    directory = mkdtempSync(join(tmpdir(), "database-governance-"));
    const relativeImport = relative(directory, resolve("packages/saas-cloudflare/src/database/index.ts"));
    const cases = [...CASES, { name: "relative", source: `import { getDB } from ${JSON.stringify(relativeImport)}; getDB().transaction(work);`, errors: 1 }];
    for (const item of cases) {
      writeFileSync(join(directory, `${item.name}.ts`), item.source);
    }
    const plugin = join(directory, "plugin.mjs");
    writeFileSync(plugin, `import { noD1TransactionsRule } from ${JSON.stringify(resolve("tools/lint/oxlint/database/no-d1-transactions.js"))}; export default { meta: { name: "database" }, rules: { "no-d1-transactions": noD1TransactionsRule } };`);
    const config = join(directory, "oxlint.json");
    writeFileSync(config, JSON.stringify({ categories: { correctness: "off" }, jsPlugins: [{ name: "database", specifier: plugin }], rules: { "database/no-d1-transactions": "error" } }));
    const result = spawnSync(resolve("node_modules/.bin/oxlint"), ["--config", config, "--no-ignore", "--threads", "1", "--format", "json", directory], { encoding: "utf8", timeout: 30_000 });
    if (result.error) {
      throw result.error;
    }
    exitCode = result.status;
    diagnostics = JSON.parse(result.stdout).diagnostics;
  });

  afterAll(() => {
    if (directory) {
      rmSync(directory, { recursive: true, force: true });
    }
  });

  it("blocks proven violations with actionable errors", () => {
    expect(exitCode).toBe(1);
    expect(diagnostics.every((item) => item.severity === "error" && item.code.includes("no-d1-transactions") && item.message.includes("db.batch"))).toBe(true);
  });

  it.each(CASES)("$name", ({ name, errors }) => {
    expect(diagnostics.filter((item) => resolve(item.filename) === join(directory, `${name}.ts`))).toHaveLength(errors);
  });

  it("resolves the actual project database through a relative import", () => {
    expect(diagnostics.filter((item) => resolve(item.filename) === join(directory, "relative.ts"))).toHaveLength(1);
  });
});

interface TransactionCase {
  name: string;
  source: string;
  errors: number;
}

interface Diagnostic {
  filename: string;
  severity: string;
  code: string;
  message: string;
}
