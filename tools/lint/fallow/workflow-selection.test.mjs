import { expect, test } from "vitest";
import { releaseCommandArguments, releaseGithubSelectionPlan } from "../../../packages/tooling/src/operations/release-output-plan.mjs";
import { commandWords, launchedCommand, selectedInvocation, workflowCommands } from "./consumer-commands.mjs";
import { workflowValue } from "./workflow-values.mjs";

const producer = "packages/tooling/src/operations/release-command.mjs";
const planModule = "packages/tooling/src/operations/release-output-plan.mjs";
const applications = [{ id: "alpha" }, { id: "beta" }];
const workflow = `on:
  workflow_dispatch:
    inputs:
      target: {type: string, default: alpha}
jobs:
  later:
    needs: first
    env: {XSAAS_APP: "\${{ needs.first.outputs.selected }}"}
    steps:
      - run: node packages/tooling/src/application/run.mjs --app "$XSAAS_APP" -- node ${producer} runtime --ready
  first:
    env: {XSAAS_APP: "\${{ inputs.target || 'alpha' }}"}
    outputs: {selected: "\${{ steps.identity.outputs.app }}"}
    steps:
      - id: identity
        run: node packages/tooling/src/application/run.mjs --app "$XSAAS_APP" -- node ${producer} plan --github
`;

function selectionOutputs({ command }) {
  const tokens = commandWords(command);
  const nested = launchedCommand({ tokens });
  const application = applications.find(({ id }) => id === tokens[3]);
  if (!application || nested[0] !== "node" || nested[1] !== producer) {
    return null;
  }
  const { command: operation, values } = releaseCommandArguments({ args: nested.slice(2) });
  return { producer, module: planModule, outputs: releaseGithubSelectionPlan({ application, command: operation, github: values.github }) };
}

function consumers(text = workflow, domain = applications) {
  return workflowCommands({ text, source: "renamed.yml", applications: domain, selectionOutputs }).filter(({ command }) => command.endsWith("runtime --ready"));
}

test("native output identity flows through real step/job/needs edges independently of their names", () => {
  for (const text of [workflow, workflow.replaceAll("first", "renamed-job").replaceAll("identity", "renamed-step")]) {
    const commands = consumers(text);
    expect(new Set(commands.map(({ env }) => env.XSAAS_APP))).toEqual(new Set(["alpha", "beta"]));
    for (const command of commands) {
      const selected = selectedInvocation({ input: command, app: command.env.XSAAS_APP });
      expect(selected.tokens).toContain("runtime");
      expect(command.selectionProvenance).toEqual([expect.objectContaining({ workflow: "renamed.yml", producer, module: planModule, output: "app", command: expect.stringContaining("plan --github") })]);
    }
  }
  expect(consumers(workflow, [{ id: "alpha" }]).every(({ env }) => env.XSAAS_APP === "alpha")).toBe(true);
});

test("missing producers, output keys and needs never acquire a selected identity", () => {
  for (const text of [
    workflow.replace(" plan --github", " build --github"),
    workflow.replace(" plan --github", " plan"),
    workflow.replace("steps.identity.outputs.app", "steps.absent.outputs.app"),
    workflow.replace("steps.identity.outputs.app", "steps.identity.outputs.other"),
    workflow.replace("    needs: first\n", ""),
    workflow.replace("needs.first.outputs.selected", "needs.first.outputs.missing"),
    workflow.replace("inputs.target || 'alpha'", "unknown.target"),
  ]) {
    expect(consumers(text).every((input) => selectedInvocation({ input, app: "alpha" }) === null && selectedInvocation({ input, app: "beta" }) === null)).toBe(true);
  }
  expect(() => consumers(workflow.replace("  first:\n", "  first:\n    needs: later\n"))).toThrow("Cyclic");
});

test("fallback belongs only to an empty input and consumer environment overrides the edge", () => {
  const value = "${{ inputs.target || 'alpha' }}";
  expect(workflowValue({ value, matrix: {}, inputs: { target: "" } })).toBe("alpha");
  for (const target of ["invalid", " ", "beta"]) {
    expect(workflowValue({ value, matrix: {}, inputs: { target } })).toBe(target);
  }
  const overridden = workflow.replace("      - run:", "      - env: {XSAAS_APP: beta}\n        run:");
  expect(consumers(overridden).every(({ env }) => env.XSAAS_APP === "beta")).toBe(true);
});
