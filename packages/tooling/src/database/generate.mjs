/** @aiPurpose Include canonical custom SQLite schema in new initial or explicitly requested custom migrations. */
import { spawnSync } from "node:child_process";
import { appendFileSync, existsSync, readFileSync, readdirSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { resolveApplicationContext } from "../application/context.mjs";

const application = resolveApplicationContext();
const PROJECT_ROOT = application.databaseRoot;
const MIGRATIONS_DIRECTORY = application.migrationRoot;
if (MIGRATIONS_DIRECTORY !== join(PROJECT_ROOT, "migrations")) {
  throw new Error("Shared migration history is read-only; select an application-owned migration directory before generating SQL.");
}
const INITIAL_SNAPSHOT_ID = "00000000-0000-0000-0000-000000000000";
const DRIZZLE_BIN = join(dirname(createRequire(import.meta.url).resolve("drizzle-kit")), "bin.cjs");

const customSchema = readFileSync(join(application.repoRoot, "packages/saas-server/src/modules/cms/storage/custom-schema.sql"), "utf8").trim();
const existingDirectories = new Set(existsSync(MIGRATIONS_DIRECTORY) ? readdirSync(MIGRATIONS_DIRECTORY) : []);
const includeCustomSchema = process.argv.includes("--custom-schema");
const drizzleArgs = process.argv.slice(2).filter((argument) => argument !== "--custom-schema");
if (includeCustomSchema) {
  for (const entry of existingDirectories) {
    const migration = join(MIGRATIONS_DIRECTORY, entry, "migration.sql");
    if (existsSync(migration) && /CREATE\s+VIRTUAL\s+TABLE\s+(?:IF\s+NOT\s+EXISTS\s+)?[`"\[]?cms_entry_search\b/i.test(readFileSync(migration, "utf8"))) {
      throw new Error("CMS search schema is already declared in migration history; generate a reviewed incremental change instead.");
    }
  }
}
const result = spawnSync(process.execPath, [DRIZZLE_BIN, "generate", "--name", ...drizzleArgs, ...(includeCustomSchema ? ["--custom"] : [])], {
  cwd: PROJECT_ROOT,
  stdio: "inherit",
});
if (result.error) {
  throw result.error;
}
if (result.status !== 0) {
  process.exit(result.status ?? 1);
}

if (existsSync(MIGRATIONS_DIRECTORY)) {
  for (const entry of readdirSync(MIGRATIONS_DIRECTORY, { withFileTypes: true })) {
    if (!entry.isDirectory() || existingDirectories.has(entry.name)) {
      continue;
    }
    const directory = join(MIGRATIONS_DIRECTORY, entry.name);
    const snapshotPath = join(directory, "snapshot.json");
    const migrationPath = join(directory, "migration.sql");
    if (!existsSync(snapshotPath) || !existsSync(migrationPath)) {
      continue;
    }
    const { prevIds } = JSON.parse(readFileSync(snapshotPath, "utf8"));
    if (!includeCustomSchema && (prevIds.length !== 1 || prevIds[0] !== INITIAL_SNAPSHOT_ID)) {
      continue;
    }
    appendFileSync(migrationPath, `\n--> statement-breakpoint\n${customSchema}\n`);
  }
}
