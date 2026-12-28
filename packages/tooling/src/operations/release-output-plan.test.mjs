import { expect, test } from "vitest";
import { releaseCommandArguments, releaseGithubRunMode, releaseGithubSelectionPlan, requireMainDeploymentEnvironment } from "./release-output-plan.mjs";

test("only plan --github projects the explicitly resolved identity without resource inputs", () => {
  const application = { id: "renamed-app", get target() { throw new Error("No resource planning"); } };
  for (const args of [["plan", "--github"], ["plan", "--ready", "--github"]]) {
    const { command, values } = releaseCommandArguments({ args });
    expect(releaseGithubSelectionPlan({ application, command, github: values.github })).toEqual({ app: application.id });
  }
  for (const args of [["plan"], ["build", "--github"], ["verify"], ["runtime", "--ready"], ["migrations", "--state", "state.json"]]) {
    const { command, values } = releaseCommandArguments({ args });
    expect(releaseGithubSelectionPlan({ application, command, github: values.github })).toEqual({});
  }
  expect(() => releaseCommandArguments({ args: ["plan", "--unknown"] })).toThrow();
  expect(() => releaseCommandArguments({ args: ["plan", "--github=false"] })).toThrow();
});

test.each([
  ["pull_request", "refs/pull/42/merge", true, true, false, false, "candidate"],
  ["pull_request", "refs/pull/42/merge", false, true, false, false, "checks"],
  ["pull_request", "refs/pull/42/merge", true, false, false, false, "checks"],
  ["push", "refs/heads/main", false, true, false, false, "checks"],
  ["workflow_dispatch", "refs/heads/release/fieldnotes-ci", false, true, false, false, "candidate"],
  ["workflow_dispatch", "refs/heads/main", false, true, false, true, "test-release"],
  ["workflow_dispatch", "refs/heads/main", false, true, true, false, "publish"],
])("routes %s on %s (same repo %s, ready %s, publish %s, shortcut %s) to %s",
  (event, ref, sameRepositoryPullRequest, ready, publish, testRelease, mode) => {
    expect(releaseGithubRunMode({ event, ref, sameRepositoryPullRequest, ready, publish, testRelease })).toBe(mode);
  });

test("rejects publishing from a candidate branch or with deferred acceptance", () => {
  const publish = { event: "workflow_dispatch", publish: true };
  expect(() => releaseGithubRunMode({ ...publish, ref: "refs/heads/release/fieldnotes-ci" })).toThrow("only from main");
  expect(() => releaseGithubRunMode({ ...publish, ref: "refs/heads/main", testRelease: true })).toThrow("mutually exclusive");
});

test("requires the selected existing environment to permit exactly the main branch and no tags", () => {
  const name = "starter-production";
  const environment = { name, deployment_branch_policy: { protected_branches: false, custom_branch_policies: true } };
  const main = { name: "main", type: "branch" };
  const policies = { total_count: 1, branch_policies: [main] };
  expect(() => requireMainDeploymentEnvironment({ name, environment, policies })).not.toThrow();
  for (const candidate of [
    { environment: undefined },
    { environment: { ...environment, name: "another-production" } },
    { environment: { name, deployment_branch_policy: null } },
    { environment: { name, deployment_branch_policy: { protected_branches: true, custom_branch_policies: false } } },
    { policies: undefined },
    { policies: { total_count: 1 } },
    { policies: { ...policies, branch_policies: [{ ...main, type: "tag" }] } },
    { policies: { ...policies, branch_policies: [{ ...main, name: "*" }] } },
    { policies: { total_count: 2, branch_policies: [main, { name: "release/*", type: "branch" }] } },
  ]) {
    expect(() => requireMainDeploymentEnvironment({ name, environment, policies, ...candidate })).toThrow("only the main branch");
  }
});
