import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, expect, test } from "vitest";
import { planChangedChecks } from "./changed.mjs";
import { checkStage } from "./stages.mjs";
import { parseGovernanceLintConfig } from "../../tools/lint/governance/rule-documentation.mjs";

const ROOT = fileURLToPath(new URL("../../", import.meta.url));
const roots = [];
afterEach(() => {
  for (const root of roots.splice(0)) {
    rmSync(root, { recursive: true, force: true });
  }
});

test("local code checks scope files and related tests, while typed checks remain explicit", () => {
  const plan = selection(["scripts/checks/stages.mjs"]);
  expect(plan.stages.map((stage) => stage.name)).toEqual(["check:structure", "oxlint", "unit:targeted"]);
  const lint = plan.stages.find((stage) => stage.name === "oxlint");
  expect(lint.args).toContain(".oxlintrc.local.json");
  expect(lint.args).toEqual(expect.arrayContaining(["--ignore-pattern", "tools/lint/anti-slop/**"]));
  expect(lint.args).not.toContain("--type-aware");
  expect(plan.stages.at(-1).args).toContain("./scripts/checks/stages.test.mjs");
  expect(plan.stages.at(-1).args).not.toContain("./scripts/checks/stages.mjs");
  const traced = planChangedChecks({ root: ROOT, changes: { base: "HEAD", selection: "explicit", files: [{ path: "scripts/checks/stages.mjs", exists: true }] }, related: true });
  expect(traced.stages.at(-1).name).toBe("unit:related");
  expect(traced.stages.at(-1).args).toContain("./scripts/checks/stages.mjs");
  expect(plan.integrationReasons).toHaveLength(1);
  expect(selection(["src/lib/action-error.ts"], true).stages.find((stage) => stage.name === "oxlint").args).toContain("--type-aware");
  expect(checkStage({ name: "oxlint", args: ["--type-aware"] }).args).not.toContain(".oxlintrc.local.json");
});

test("styles, documentation and governance select their owning native tools", () => {
  const plan = selection(["src/example.scss", "docs/example.md", "tools/lint/governance/README.md"]);
  expect(plan.stages.map((stage) => stage.name)).toEqual(["docs:check", "check:structure", "lint:styles", "check:governance"]);
  expect(plan.stages.find((stage) => stage.name === "lint:styles").args.at(-1)).toBe("./src/example.scss");
  expect(selection([".controller/task.md"]).stages).toEqual([]);
  expect(selection([".oxlintrc.local.json"]).stages.map((stage) => stage.name)).toContain("check:governance");
});

test("deleted files remain structure and reverse-test inputs and explicitly require integration", () => {
  const plan = planChangedChecks({ root: ROOT, related: true, changes: { base: "HEAD", selection: "explicit", files: [{ path: "src/removed.ts", exists: false }] } });
  expect(plan.stages.map((stage) => stage.name)).toEqual(["check:structure", "unit:related"]);
  expect(plan.stages[0].args).toContain("src/removed.ts");
  expect(plan.integrationReasons.join(" ")).toContain("Deleted or renamed");
  expect(selection([]).stages).toEqual([]);
});

test("translation and guide changes retain prerequisite validation", () => {
  expect(selection(["apps/example/messages/en/client.json"]).stages[0].name).toBe("i18n:check");
  expect(selection(["packages/ui/src/editor/node.ts"]).stages.map((stage) => stage.name)).toContain("design-system:guides:check");
  expect(selection(["packages/saas-admin/src/features/cms/_components/editor/node.ts"]).stages.map((stage) => stage.name)).toContain("design-system:guides:check");
});

test("colocated native host tests keep their Node runner in targeted and related plans", () => {
  for (const related of [false, true]) {
    const plan = planChangedChecks({ root: ROOT, related, changes: {
      base: "HEAD", selection: "explicit", files: [
        { path: "tools/storybook/aliases.ts", exists: true },
        { path: "tools/storybook/aliases.test.mjs", exists: true },
        { path: "scripts/checks/stages.test.mjs", exists: true },
      ],
    } });
    const native = plan.stages.find((stage) => stage.name === "unit:native");
    const vitest = plan.stages.find((stage) => stage.name === (related ? "unit:related" : "unit:targeted"));
    expect(native.args).toEqual(["scripts/checks/unit.mjs", "--native", "./tools/storybook/aliases.test.mjs"]);
    expect(vitest.args).toContain("./scripts/checks/stages.test.mjs");
    expect(vitest.args).not.toContain("./tools/storybook/aliases.test.mjs");
  }
});

test("the inherited local config disables project analysis while native file rules still reject violations", () => {
  const root = mkdtempSync(join(ROOT, "scripts/checks/.fixture-local-"));
  roots.push(root);
  const source = join(root, "subject.ts");
  const env = { ...process.env, TS_API_TIMING_DIR: root };
  const args = ["--config", join(ROOT, ".oxlintrc.local.json"), "--disable-nested-config", "--threads", "1", "--format", "json", source];
  writeFileSync(source, "export const value = 1 == '1';\n");
  const rejected = spawnSync(join(ROOT, "node_modules/.bin/oxlint"), args, { cwd: ROOT, encoding: "utf8", env, timeout: 20000 });
  assert.equal(rejected.status, 1, rejected.stderr + rejected.stdout);
  const output = JSON.parse(rejected.stdout);
  expect(output.diagnostics.some((item) => item.code?.includes("eqeqeq"))).toBe(true);
  expect(output.diagnostics.some((item) => item.code?.includes("no-unused-module-exports"))).toBe(false);
  writeFileSync(source, "export const value = 1;\n");
  const accepted = spawnSync(join(ROOT, "node_modules/.bin/oxlint"), args, { cwd: ROOT, encoding: "utf8", env, timeout: 20000 });
  assert.equal(accepted.status, 0, accepted.stderr + accepted.stdout);
  expect(readdirSync(root).some((file) => file.startsWith("unused-exports-"))).toBe(false);
  const full = parseGovernanceLintConfig(readFileSync(join(ROOT, ".oxlintrc.json"), "utf8"));
  expect(full.rules["project/no-unused-module-exports"][0]).toBe("error");
  const ignoredRoot = mkdtempSync(join(ROOT, "tools/lint/anti-slop/.fixture-ignore-"));
  roots.push(ignoredRoot);
  const ignored = join(ignoredRoot, "subject.ts");
  writeFileSync(ignored, "export const value = 1 == '1';\n");
  const plan = selection([relative(ROOT, ignored)]);
  const invocation = plan.stages.find((stage) => stage.name === "oxlint").args;
  const ignoredResult = spawnSync(join(ROOT, "node_modules/.bin/oxlint"), invocation.slice(invocation.indexOf("--") + 1), { cwd: ROOT, encoding: "utf8", env, timeout: 20000 });
  assert.equal(ignoredResult.status, 0, ignoredResult.stderr + ignoredResult.stdout);
}, 60000);

function selection(paths, typed = false) {
  return planChangedChecks({ root: ROOT, typed, changes: { base: "HEAD", selection: "explicit", files: paths.map((path) => ({ path, exists: true })) } });
}
