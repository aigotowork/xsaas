import { globSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, test } from "vitest";
import { parseCLI } from "vitest/node";
import { applicationTestPaths, checkApplication, nativeUnitFiles } from "./application.mjs";
import { planUnitChecks } from "./unit.mjs";

const application = checkApplication();

test("every discovered host Node suite has one native execution path and no Vitest registration", () => {
  const paths = applicationTestPaths({ application });
  const native = nativeUnitFiles({ application });
  const vitest = globSync(paths.unit, { cwd: application.repoRoot, exclude: paths.unitExclude });
  expect(native).toEqual(expect.arrayContaining(["tools/storybook/aliases.test.mjs", "tools/storybook/story-selection.test.mjs", "tools/storybook/watch.test.mjs"]));
  expect(new Set(native).size).toBe(native.length);
  for (const file of native) {
    expect(readFileSync(join(application.repoRoot, file), "utf8")).toContain('"node:test"');
    expect(vitest).not.toContain(file);
  }
  for (const file of vitest) {
    expect({ file, usesNodeTest: /from\s+["']node:test["']/.test(readFileSync(join(application.repoRoot, file), "utf8")) }).toEqual({ file, usesNodeTest: false });
  }
  const plan = planUnitChecks({ application });
  expect(plan.map((stage) => stage.name)).toEqual(["vitest", "native"]);
  expect(plan[0].args).toEqual(["scripts/checks/run.mjs", "--unit", "900", "vitest", "run", "--config", "vitest.unit.config.ts"]);
  expect(plan[1].args.slice(-native.length)).toEqual(native);
});

test("native-only selections never broaden into a default Vitest or Node scan", () => {
  const file = "tools/storybook/aliases.test.mjs";
  const plan = planUnitChecks({ application, args: [file, "--testNamePattern", "exact"] });
  expect(plan.map((stage) => stage.name)).toEqual(["native"]);
  expect(plan[0].args.slice(-3)).toEqual(["--test-name-pattern", "exact", file]);
  expect(() => planUnitChecks({ application, args: ["--native", "missing.test.mjs"] })).toThrow("empty native run");
  expect(planUnitChecks({ application, args: ["--native", "tools/storybook"] })[0].args).toEqual(expect.arrayContaining(nativeUnitFiles({ application })));
});

test("mixed or Vitest-only filters preserve original options and exact native coverage", () => {
  const args = ["tools/storybook/aliases.test.mjs", "scripts/checks/stages.test.mjs", "--maxWorkers=1"];
  const plan = planUnitChecks({ application, args });
  expect(plan.map((stage) => stage.name)).toEqual(["vitest", "native"]);
  expect(plan[0].args.slice(-args.length)).toEqual(args);
  expect(plan[1].args.at(-1)).toBe("tools/storybook/aliases.test.mjs");
  expect(planUnitChecks({ application, args: ["scripts/checks/stages.test.mjs"] }).map((stage) => stage.name)).toEqual(["vitest"]);
  expect(planUnitChecks({ application, args: ["missing.test.mjs"] }).map((stage) => stage.name)).toEqual(["vitest"]);
});

test("pnpm's leading separator keeps explicit files scoped in both native test runners", () => {
  const vitestFile = "scripts/checks/stages.test.mjs";
  const nativeFile = "tools/storybook/aliases.test.mjs";
  const plan = planUnitChecks({ application, args: ["--", vitestFile, nativeFile, "--maxWorkers=1", "--testNamePattern", "exact"] });
  expect(plan.map((stage) => stage.name)).toEqual(["vitest", "native"]);
  const invocation = plan[0].args.slice(plan[0].args.indexOf("vitest"));
  const parsed = parseCLI(invocation);
  expect(parsed.filter).toEqual([vitestFile, nativeFile]);
  expect(parsed.options).toMatchObject({ maxWorkers: 1, testNamePattern: "exact" });
  expect(plan[1].args.slice(-3)).toEqual(["--test-name-pattern", "exact", nativeFile]);
  expect(planUnitChecks({ application, args: ["--", nativeFile] }).map((stage) => stage.name)).toEqual(["native"]);
  expect(planUnitChecks({ application, args: ["--native", "--", nativeFile] })[0].args.slice(-1)).toEqual([nativeFile]);
  expect(planUnitChecks({ application, args: ["--", vitestFile] }).map((stage) => stage.name)).toEqual(["vitest"]);
  expect(() => planUnitChecks({ application, args: ["--", "--native", "missing.test.mjs"] })).toThrow("empty native run");
  expect(() => planUnitChecks({ application, args: ["--native", "--", "missing.test.mjs"] })).toThrow("empty native run");
});
