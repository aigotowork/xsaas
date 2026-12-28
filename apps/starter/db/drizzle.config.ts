import { defineConfig } from 'drizzle-kit';
import fs from "node:fs";
import path from "node:path";
import { resolveApplicationContext } from "../../../packages/tooling/src/application/context.mjs";

const application = resolveApplicationContext({ app: "starter" });

function getLocalD1DB() {
  try {
    const basePath = path.join(application.localStateRoot, "v3/d1");
    const dbFile = fs
      .readdirSync(basePath, { encoding: "utf-8", recursive: true })
      .find((f) => f.endsWith(".sqlite"));

    if (!dbFile) {
      throw new Error(`.sqlite file not found in ${basePath}`);
    }

    const url = path.resolve(basePath, dbFile);
    return url;
  } catch (err) {
    console.error(err)

    return null;
  }
}

export default defineConfig({
  out: application.migrationRoot,
  // The generator runs with databaseRoot as cwd; keep schema discovery native.
  schema: "./schema.ts",
  dialect: 'sqlite',
  ...(process.env.NODE_ENV === "production"
    ? {
      driver: "d1-http",
      dbCredentials: {
        accountId: process.env.CLOUDFLARE_ACCOUNT_ID,
        databaseId: process.env.DATABASE_ID,
        token: process.env.CLOUDFLARE_API_TOKEN,
      },
    }
    : {
      dbCredentials: {
        url: getLocalD1DB(),
      },
    }),
});
