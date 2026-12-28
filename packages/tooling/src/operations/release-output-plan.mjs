import { parseArgs } from "node:util";

/** Parse the actual release CLI without reading selection, resources or environment. */
export function releaseCommandArguments({ args }) {
  const { positionals: [command], values } = parseArgs({ args, allowPositionals: true, options: {
    ready: { type: "boolean", default: false },
    github: { type: "boolean", default: false },
    state: { type: "string" },
  } });
  return { command, values };
}

/** Only the real plan --github producer publishes a selected application identity. */
export function releaseGithubSelectionPlan({ application, command, github }) {
  return command === "plan" && github ? { app: application.id } : {};
}

/** Decide which stages this GitHub run requests. Readiness and permission to publish are separate. */
export function releaseGithubRunMode({ event, ref, sameRepositoryPullRequest, ready, publish, testRelease }) {
  if (event !== "workflow_dispatch") {
    return event === "pull_request" && sameRepositoryPullRequest && ready ? "candidate" : "checks";
  }
  if (publish && testRelease) {
    throw new Error("publish and test_release are mutually exclusive; deployment requires full acceptance.");
  }
  if (publish && ref !== "refs/heads/main") {
    throw new Error("Remote release is supported only from main.");
  }
  return publish ? "publish" : testRelease ? "test-release" : "candidate";
}

/** Reject an open, protected-branches-only, or differently scoped deployment environment. */
export function requireMainDeploymentEnvironment({ name, environment, policies }) {
  const scope = environment?.deployment_branch_policy;
  const rules = Array.isArray(policies?.branch_policies) ? policies.branch_policies : [];
  const [rule] = rules;
  if (environment?.name !== name || scope?.protected_branches !== false || scope.custom_branch_policies !== true
    || policies?.total_count !== 1 || rules.length !== 1 || rule?.name !== "main" || rule.type !== "branch") {
    throw new Error(`${name} must already exist and allow deployments from only the main branch (no tags).`);
  }
}
