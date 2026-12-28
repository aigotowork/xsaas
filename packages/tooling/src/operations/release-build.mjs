import { rmSync } from "node:fs";
import path from "node:path";

import { runApplicationCommand } from "../application/command.mjs";
import { createReleaseCandidate } from "./release-artifact.mjs";

/** Only a fresh native child build can mint a candidate; old E2E output cannot be relabelled. */
export async function buildReleaseCandidate({ context, plan, commit, publicSiteUrl, buildInputs, build = runApplicationCommand }) {
  if (!plan.target.siteUrl || publicSiteUrl !== plan.target.siteUrl) {
    throw new Error("Release build requires the selected production NEXT_PUBLIC_SITE_URL.");
  }
  rmSync(path.join(context.outputRoot, "release-candidate.json"), { force: true });
  rmSync(context.hostOutputRoot, { recursive: true, force: true });
  rmSync(path.join(context.outputRoot, "bundle-analysis"), { recursive: true, force: true });
  rmSync(path.join(context.outputRoot, "deployment-artifact.json"), { force: true });
  rmSync(path.join(context.hostRoot, ".wrangler/deploy/config.json"), { force: true });
  const code = await build({ context, name: "build" });
  if (code !== 0) {
    throw new Error(`Release build failed with exit ${code}; no candidate was sealed.`);
  }
  return createReleaseCandidate({ context, commit, siteUrl: plan.target.siteUrl, publicSiteUrl, buildInputs });
}
