/** Explicit native local fixture stage; the normal application never imports this entry. */
import assert from "node:assert/strict";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { realpath } from "node:fs/promises";
import { getPlatformProxy } from "wrangler";
import { resolveApplicationContext } from "@xsaas/tooling/application/context.mjs";
import { provisionLibraryAccounts } from "./provision-library.ts";

const application = resolveApplicationContext();
const expectedAppId = path.basename(path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../.."));
assert.equal(application.id, expectedAppId);
assert.equal(process.argv[2], "--state-root");
assert.equal(process.argv.length, 4);
const stateRoot = await realpath(process.argv[3]);
const cacheRoot = await realpath(application.cacheRoot);
const relative = path.relative(cacheRoot, stateRoot);
assert.ok(relative && relative !== ".." && !relative.startsWith(`..${path.sep}`) && !path.isAbsolute(relative), "Fixture state must be inside the selected app's disposable cache.");
// Wrangler CLI appends v3 to --persist-to; the platform proxy takes that directory directly.
const platform = await getPlatformProxy({ configPath: application.wranglerConfigPath, persist: { path: path.join(stateRoot, "v3") }, remoteBindings: false });
try {
  assert.ok(platform.env.D1_DB, "The selected app must expose its real local D1 binding.");
  await provisionLibraryAccounts({ database: platform.env.D1_DB });
} finally {
  await platform.dispose();
}
