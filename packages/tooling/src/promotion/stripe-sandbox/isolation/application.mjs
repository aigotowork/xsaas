import { basename, dirname, resolve } from "node:path";
import { resolveApplicationContext } from "../../../application/context.mjs";

/** A sandbox fixture receives an explicit native host root, then uses normal application validation. */
export function resolveSandboxApplication({ projectRoot }) {
  const hostRoot = resolve(projectRoot);
  const context = resolveApplicationContext({ app: basename(dirname(hostRoot)), root: resolve(hostRoot, "../../..") });
  if (context.hostRoot !== hostRoot) {
    throw new Error("sandbox_fixture:application_host_required");
  }
  return context;
}

/** Only generated build state is disposable; D1, catalogs and evidence are retained separately. */
export function sandboxBuildOutputs(context) {
  return [context.hostOutputRoot, resolve(context.hostRoot, ".wrangler/deploy"),
    resolve(context.cacheRoot, "e2e/build-fingerprint.json")];
}
