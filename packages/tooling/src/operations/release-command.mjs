import { appendFileSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

import { resolveApplicationContext } from "../application/context.mjs";
import { verifyReleaseCandidate } from "./release-artifact.mjs";
import { buildReleaseCandidate } from "./release-build.mjs";
import { verifyReleaseMigrations } from "./release-migrations.mjs";
import { planApplicationRelease, requireReleaseReady, selectedGithubVariables } from "./release-plan.mjs";
import { publicBuildVariables } from "./public-build-variables.mjs";
import { runReleaseCandidate } from "./release-runtime.mjs";
import { releaseCommandArguments, releaseGithubRunMode, releaseGithubSelectionPlan } from "./release-output-plan.mjs";

const { command, values } = releaseCommandArguments({ args: process.argv.slice(2) });
const context = resolveApplicationContext();
const githubVariables = JSON.parse(process.env.GITHUB_VARIABLES_JSON ?? "{}");
const selectedVariables = selectedGithubVariables({ context, variables: githubVariables });
const plan = planApplicationRelease({ context, variables: githubVariables });
const runMode = command === "plan" && values.github ? releaseGithubRunMode({
  event: process.env.GITHUB_EVENT_NAME, ref: process.env.GITHUB_REF,
  sameRepositoryPullRequest: process.env.RELEASE_SAME_REPOSITORY_PR === "true", ready: plan.problems.length === 0,
  publish: process.env.RELEASE_PUBLISH === "true", testRelease: process.env.RELEASE_TEST_RELEASE === "true",
}) : "checks";
if (values.ready || runMode !== "checks") {
  requireReleaseReady(plan);
}
if (command === "plan") {
  if (values.github) {
    const outputs = {
      ...releaseGithubSelectionPlan({ application: context, command, github: values.github }),
      mode: runMode, environment: runMode === "publish" ? `${plan.app}-production` : "",
      artifact: plan.artifact, concurrency: plan.concurrency, prefix: plan.variablePrefix,
      account: plan.target.accountId ?? "", database: plan.target.database ?? "", site: plan.target.siteUrl ?? "", zone: plan.target.zoneId ?? "",
      wrangler: plan.paths.wrangler, "built-wrangler": plan.paths.builtWrangler,
      "migration-query": plan.migrationQuery,
    };
    for (const [name, value] of Object.entries(outputs)) {
      if (/[\r\n]/.test(value)) {
        throw new Error("Release output must be a single line.");
      }
      appendFileSync(process.env.GITHUB_OUTPUT, `${name}=${value}\n`);
    }
  }
  console.log(JSON.stringify(plan, null, 2));
} else if (command === "build" || command === "verify" || command === "runtime") {
  const buildInputs = publicBuildVariables({
    ...selectedVariables,
    NEXT_PUBLIC_SITE_URL: process.env.NEXT_PUBLIC_SITE_URL ?? selectedVariables.NEXT_PUBLIC_SITE_URL ?? plan.target.siteUrl,
  });
  const input = { context, commit: process.env.GITHUB_SHA, siteUrl: plan.target.siteUrl, publicSiteUrl: process.env.NEXT_PUBLIC_SITE_URL, buildInputs };
  const filename = path.join(context.repoRoot, plan.paths.candidate);
  if (command === "build") {
    writeFileSync(filename, JSON.stringify(await buildReleaseCandidate({ ...input, plan }), null, 2) + "\n");
  } else if (command === "verify") {
    verifyReleaseCandidate({ ...input, candidate: JSON.parse(readFileSync(filename, "utf8")) });
  } else {
    const candidate = JSON.parse(readFileSync(filename, "utf8"));
    verifyReleaseCandidate({ ...input, candidate });
    const evidence = await runReleaseCandidate({ context });
    verifyReleaseCandidate({ ...input, candidate });
    console.log(JSON.stringify(evidence, null, 2));
  }
  console.log(`Release candidate ${command}: ${context.id}`);
} else if (command === "migrations" && values.state) {
  const pending = verifyReleaseMigrations({ context, state: JSON.parse(readFileSync(values.state, "utf8")) });
  console.log(`Reviewed compatible pending migrations: ${pending.length}`);
} else {
  throw new Error("Usage: release-command.mjs plan|build|verify|runtime|migrations [--ready] [--github] [--state PATH]");
}
