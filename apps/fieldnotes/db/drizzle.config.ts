/** @aiPurpose Generate this application's increment from its own schema and inherited history. */
import { defineConfig } from "drizzle-kit";
import { resolveApplicationContext } from "../../../packages/tooling/src/application/context.mjs";

const application = resolveApplicationContext({ app: "fieldnotes" });

export default defineConfig({
  dialect: "sqlite",
  // The generator runs with databaseRoot as cwd; keep schema discovery native.
  schema: "./schema.ts",
  out: application.migrationRoot,
});
