import { expect, test, vi } from "vitest";
import { checkStage } from "./stages.mjs";
import { ENGINEERING_PROJECT, checkStagePlan, gateStagePlan } from "./stage-plan.mjs";

test("engineering compiler has a real explicit project and never selects an ambient app", () => {
  vi.stubEnv("XSAAS_APP", "absent-poison");
  try {
    expect(checkStage({ name: "compiler", project: ENGINEERING_PROJECT })).toEqual({ name: "compiler", command: "tsrs", args: ["--build", "--noEmit", ENGINEERING_PROJECT], repository: true });
    expect(gateStagePlan({ gate: "engineering", args: ["--force"] })).toEqual([{ name: "compiler", command: "tsrs", args: ["--build", "--noEmit", ENGINEERING_PROJECT, "--force"], repository: true }]);
    expect(() => checkStagePlan({ name: "compiler" })).toThrow("explicit");
    expect(() => gateStagePlan({ gate: "typecheck" })).toThrow("explicit");
  } finally {
    vi.unstubAllEnvs();
  }
});

test("selected typecheck keeps i18n then just its own compiler and exact final arguments", () => {
  const context = { id: "chosen", appRoot: "/snapshot/apps/chosen" };
  expect(gateStagePlan({ gate: "typecheck", context, args: ["--force"] })).toEqual([
    { name: "i18n:check", command: process.execPath, args: ["packages/tooling/src/application/command.mjs", "--app", "chosen", "i18n:check"] },
    { name: "compiler", command: "tsrs", args: ["--build", "--noEmit", "/snapshot/apps/chosen/tsconfig.json", "--force"] },
  ]);
});

test("repository lint stages keep their own role inside a selected application gate", () => {
  const context = { id: "chosen", appRoot: "/snapshot/apps/chosen" };
  const plan = gateStagePlan({ gate: "lint", context });
  expect(plan.filter((stage) => stage.repository).map((stage) => stage.name)).toEqual(["docs:check", "check:structure", "oxlint", "lint:styles", "check:governance"]);
  expect(plan.find((stage) => stage.name === "i18n:check").repository).toBeUndefined();
  expect(plan.find((stage) => stage.name === "design-system:guides:check").repository).toBeUndefined();
});
