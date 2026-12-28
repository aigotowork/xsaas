import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { parse } from "yaml";

import { discoverApplications } from "../application/context.mjs";
import { buildCiMatrix } from "./ci-matrix.mjs";

test("product release retains native acceptance without depending on the analysis tool", () => {
  const { jobs } = workflow("deploy.yml");
  const dependencies = ancestors({ jobs, root: "publish" });
  for (const job of ["static-checks", "storybook-tests", "integration-tests", "e2e-tests", "candidate-runtime"]) {
    expect(dependencies.has(job)).toBe(true);
  }
  for (const job of ["static-checks", "storybook-tests", "integration-tests", "e2e-tests"]) {
    expect(jobs["release-build"].if).toContain(`needs.${job}.result == 'success'`);
    expect(jobs[job].needs).toContain("release-target");
    expect(jobs[job].if).toContain("needs.release-target.outputs.docs-only != 'true'");
  }
  for (const name of dependencies) {
    const commands = (jobs[name].steps ?? []).map((step) => step.run ?? "").join("\n");
    expect(commands).not.toMatch(/tools\/lint\/fallow\/(?:build|audit)\.mjs/);
    expect(name).not.toBe("analysis-tool");
  }
  expect(jobs["release-target"].steps[0].with["fetch-depth"]).toBe(0);
  const matrixStep = jobs["release-target"].steps.find(({ id }) => id === "matrix");
  expect(matrixStep.run).toContain("packages/tooling/src/operations/ci-matrix.mjs --github");
  for (const output of ["static-matrix", "integration-matrix", "e2e-matrix", "docs-only"]) {
    expect(jobs["release-target"].outputs[output]).toBe(`\${{ steps.matrix.outputs.${output} }}`);
  }
  expect(jobs["static-checks"].strategy.matrix).toBe("${{ fromJson(needs.release-target.outputs.static-matrix) }}");
  expect(jobs["integration-tests"].strategy.matrix).toBe("${{ fromJson(needs.release-target.outputs.integration-matrix) }}");
  expect(jobs["e2e-tests"].strategy.matrix).toBe("${{ fromJson(needs.release-target.outputs.e2e-matrix) }}");
  const docsChecks = jobs["docs-checks"];
  expect(docsChecks.needs).toContain("release-target");
  const docsCommands = docsChecks.steps.map((step) => step.run ?? "").join("\n");
  expect(docsCommands).toContain("pnpm run docs:check");
  expect(docsCommands).toContain("pnpm run check:structure");
  expect(docsCommands).toContain("pnpm run check:governance");
  const requiredGate = jobs["ci-required"];
  expect(requiredGate.needs).toEqual(expect.arrayContaining(["release-target", "docs-checks", "static-checks", "storybook-tests", "integration-tests", "e2e-tests"]));
  expect(requiredGate.if).toContain("always()");
  const matrix = buildCiMatrix();
  const discoveredApps = discoverApplications().map(({ id }) => id);
  expect(matrix.staticChecks.include[0].app).toBe("starter");
  expect(new Set(matrix.staticChecks.include.map(({ app }) => app))).toEqual(new Set(discoveredApps));
  expect(matrix.integrationTests.app).toEqual(matrix.staticChecks.include.map(({ app }) => app));
  expect(jobs["integration-tests"].steps.find(({ name }) => name === "Selected application integration tests").if).toBe("matrix.app != 'starter'");
  const nativeChecks = jobs["static-checks"].steps.map((step) => step.run ?? "").join("\n");
  for (const command of [" lint", " typecheck", "generate-server-actions.mjs --check", "generate-api-clients.mjs --check", "build-api-clients.mjs"]) {
    expect(nativeChecks).toContain(command);
  }
});

test("candidate verification and deployment admit successful builds despite an unused release branch", () => {
  const { jobs } = workflow("deploy.yml");
  expect(jobs["test-release-build"].if).toBe("needs.release-target.outputs.mode == 'test-release'");
  expect(jobs["release-build"].needs).toContain("test-release-build");
  for (const name of ["candidate-runtime", "deployment-environment", "publish"]) {
    const job = jobs[name];
    // A status function replaces GitHub's implicit success() across the skipped test-release branch.
    expect(job.if).toContain("!cancelled()");
    for (const required of job.needs) {
      expect(job.if).toContain(`needs.${required}.result == 'success'`);
    }
    expect(job.if).not.toContain("||");
    expect(job["continue-on-error"]).toBeUndefined();
  }
  expect(jobs.publish.needs).toContain("candidate-runtime");
  expect(jobs.publish.needs).toContain("deployment-environment");
});

test("ready same-repository pull requests and explicit rehearsals run the fixed candidate without deployment credentials", () => {
  const { jobs } = workflow("deploy.yml");
  const selection = jobs["release-target"].steps.find(({ id }) => id === "target");
  expect(selection.env.RELEASE_SAME_REPOSITORY_PR).toContain("github.event.pull_request.head.repo.full_name == github.repository");
  expect(jobs["release-build"].if).toContain("needs.release-target.outputs.mode == 'candidate'");
  expect(jobs["release-build"].if).toContain("needs.release-target.outputs.mode == 'publish'");
  for (const name of ["release-target", "release-build", "candidate-runtime", "deployment-environment"]) {
    expect(jobs[name].environment).toBeUndefined();
    expect(JSON.stringify(jobs[name])).not.toContain("CLOUDFLARE_API_TOKEN");
  }
  const uploaded = jobs["release-build"].steps.find(({ name }) => name === "Upload fixed candidate");
  for (const name of ["candidate-runtime", "publish"]) {
    const download = jobs[name].steps.find(({ name }) => name === "Download fixed candidate");
    expect(download.with.name).toBe(uploaded.with.name);
    expect(download.with["run-id"]).toBeUndefined();
    expect(jobs[name].steps[0].with.ref).toBe("${{ github.sha }}");
  }
});

test("only explicit main publish enters a pre-existing GitHub environment before migration and deployment", () => {
  const { jobs } = workflow("deploy.yml");
  for (const name of ["deployment-environment", "publish"]) {
    for (const guard of ["github.event_name == 'workflow_dispatch'", "github.ref == 'refs/heads/main'", "inputs.publish && !inputs.test_release", "needs.release-target.outputs.mode == 'publish'"]) {
      expect(jobs[name].if).toContain(guard);
    }
  }
  expect(jobs["deployment-environment"].permissions.actions).toBe("read");
  expect(jobs["deployment-environment"].steps.at(-1).with.script).toContain("requireMainDeploymentEnvironment");
  expect(jobs.publish.environment.name).toBe("${{ needs.release-target.outputs.environment }}");
  const stages = jobs.publish.steps.map(({ name }) => name);
  const order = ["Download fixed candidate", "Verify candidate identity and content", "Read remote migration state",
    "Admit only reviewed compatible pending migrations", "Apply compatible expansions before deployment",
    "Verify fixed candidate again after migration", "Deploy fixed Vinext Worker without rebuilding"];
  const positions = order.map((name) => stages.indexOf(name));
  expect(positions.every((position, index) => position >= 0 && (index === 0 || position > positions[index - 1]))).toBe(true);
});

test("browser shards cover each application completely and run auxiliary journeys once", () => {
  const { jobs } = workflow("deploy.yml");
  const browser = jobs["e2e-tests"];
  const matrix = buildCiMatrix();
  const applications = matrix.staticChecks.include.map(({ app }) => app);
  for (const app of applications) {
    const rows = matrix.e2eTests.include.filter((row) => row.app === app);
    expect(rows.length).toBeGreaterThan(0);
    const total = rows[0].shards;
    expect(Number.isInteger(total) && total > 0).toBe(true);
    expect(rows.every((row) => row.shards === total)).toBe(true);
    expect(rows.map(({ shard }) => shard).sort((left, right) => left - right))
      .toEqual(Array.from({ length: total }, (_, index) => index + 1));
  }
  expect(matrix.e2eTests.include.every(({ app }) => applications.includes(app))).toBe(true);
  const journeys = browser.steps.find(({ name }) => name === "End-to-end tests");
  expect(journeys.run).toContain("--config vitest.e2e.config.ts --shard=${{ matrix.shard }}/${{ matrix.shards }}");
  expect(journeys.run).toContain("--reporter=verbose --reporter=github-actions");
  expect(journeys["continue-on-error"]).toBeUndefined();
  expect(browser.steps.find(({ name }) => name === "Standalone Vite development acceptance").if).toBe("matrix.shard == 1");
  expect(browser.steps.find(({ name }) => name === "Promotion operator and customer journeys").if)
    .toBe("matrix.app == 'starter' && matrix.shard == 1");
  for (const step of browser.steps.filter(({ uses }) => uses?.startsWith("actions/upload-artifact@"))) {
    expect(step.with.name).toContain("${{ matrix.app }}-${{ matrix.shard }}");
  }
});

test("independent analysis preserves tool verification, strict audit and raw evidence", () => {
  const analysis = workflow("native-analysis.yml");
  expect(analysis.on).toHaveProperty("pull_request");
  expect(analysis.on).toHaveProperty("workflow_dispatch");
  expect(analysis.on.push.branches).toContain("main");
  expect(analysis.jobs["repository-audit"].needs).toEqual(["analysis-tool"]);
  const build = analysis.jobs["analysis-tool"].steps.map((step) => step.run ?? "").join("\n");
  expect(build).toContain("tools/lint/fallow/build.mjs");
  expect(build).toContain("tools/lint/fallow/consumer-inputs.fixture.mjs");
  const steps = analysis.jobs["repository-audit"].steps;
  const audit = steps.find((step) => step.run?.includes("tools/lint/fallow/audit.mjs"));
  expect(audit.run).toContain('"$RUNNER_TEMP/fallow-selected" main');
  expect(audit.run).not.toMatch(/\|\|\s*(?:true|exit\s+0)/);
  expect(audit.if).toBeUndefined();
  expect(audit["continue-on-error"]).toBeUndefined();
  const evidence = steps.find((step) => step.with?.name === "repository-program-audit");
  expect(evidence.if).toBe("always()");
});

function workflow(name) {
  return parse(readFileSync(new URL(`../../../../.github/workflows/${name}`, import.meta.url), "utf8"));
}

function ancestors({ jobs, root }) {
  const result = new Set();
  const pending = [root];
  while (pending.length > 0) {
    const name = pending.pop();
    if (result.has(name)) {
      continue;
    }
    expect(jobs).toHaveProperty(name);
    result.add(name);
    const needs = jobs[name].needs ?? [];
    pending.push(...(Array.isArray(needs) ? needs : [needs]));
  }
  return result;
}
