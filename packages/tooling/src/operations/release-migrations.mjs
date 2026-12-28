import { createHash } from "node:crypto";
import { globSync, readFileSync } from "node:fs";
import path from "node:path";

import { parseWranglerConfig } from "../utils/parse-wrangler.mjs";
import { readReleaseDeclaration } from "./release-plan.mjs";

/** Admit only exact, reviewed expansions; unrelated pending history is a preparation failure. */
export function verifyReleaseMigrations({ context, state }) {
  const result = Array.isArray(state) ? state.length === 1 ? state[0] : undefined : state;
  if (!result || result.success !== true || !Array.isArray(result.results)
    || result.results.some((entry) => typeof entry.name !== "string")) {
    throw new Error("Invalid D1 migration-state response; no migration or deployment is admitted.");
  }
  const config = parseWranglerConfig({ context });
  const database = config.d1_databases?.find((entry) => entry.binding === "D1_DB");
  if (!database) {
    throw new Error("Selected Wrangler configuration has no D1_DB migration history.");
  }
  const pattern = path.relative(context.migrationRoot, path.resolve(context.hostRoot, database.migrations_pattern ?? `${database.migrations_dir}/*.sql`));
  if (pattern.startsWith("..") || path.isAbsolute(pattern)) {
    throw new Error("Migration pattern escapes the selected history.");
  }
  const files = globSync(pattern, { cwd: context.migrationRoot }).sort();
  if (files.length === 0) {
    throw new Error("Selected migration history is empty.");
  }
  const applied = new Set(result.results.map((entry) => entry.name));
  if ([...applied].some((name) => !files.includes(name))) {
    throw new Error("Remote migration history contains names absent from the fixed candidate history.");
  }
  const pending = files.filter((name) => !applied.has(name));
  const approvals = readReleaseDeclaration(context)?.compatibleMigrations ?? [];
  if (!Array.isArray(approvals) || approvals.some((approval) => typeof approval?.name !== "string" || typeof approval.sha256 !== "string" || typeof approval.evidence !== "string")) {
    throw new Error("Release migration compatibility evidence must be an array of named SQL hashes and evidence.");
  }
  for (const name of pending) {
    const approval = approvals.find((entry) => entry.name === name);
    const sql = readFileSync(path.join(context.migrationRoot, name));
    const hash = createHash("sha256").update(sql).digest("hex");
    if (!approval || approval.sha256 !== hash || typeof approval.evidence !== "string" || !approval.evidence.trim()) {
      throw new Error(`Pending migration ${name} has no exact reviewed old/new Worker compatibility evidence; prepare it explicitly before release.`);
    }
  }
  return pending;
}
