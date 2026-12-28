import { expect, it } from "vitest";
import { APPLICATION_LAUNCHER, commandSegments, launchedCommand, nodeSourceArguments, selectedInvocation, workflowCommands } from "./consumer-commands.mjs";

it("keeps actual matrix config overrides and explicit application selection", () => {
  const text = `jobs:
  tests:
    strategy:
      matrix:
        include:
          - {app: a, config: vitest.a.config.ts}
          - {app: b, config: vitest.b.config.ts}
    env: {XSAAS_APP: "\${{ matrix.app }}"}
    steps:
      - run: node runner --app "$XSAAS_APP" -- vitest run --config \${{ matrix.config }}
      - if: matrix.app == 'b'
        run: node runner --app b -- vitest run --config vitest.b.extra.config.ts
`;
  const commands = workflowCommands({ text, source: "workflow.yml", app: "a" });
  expect(commands).toHaveLength(1);
  const invocation = selectedInvocation({ input: commands[0], app: "a" });
  expect(invocation.tokens).toContain("vitest.a.config.ts");
  expect(invocation.tokens).not.toContain("vitest.b.config.ts");
  expect(selectedInvocation({ input: commands[0], app: "b" })).toBeNull();
});

it("does not assign an unbound command or competing app selections to a program", () => {
  for (const command of ["vitest run --config unused.config.ts", "node run --app a -- node nested --app b"]) {
    expect(selectedInvocation({ input: { command }, app: "a" })).toBeNull();
  }
});

it("retains unknown path expressions for explicit refusal instead of inventing roots", () => {
  const [command] = workflowCommands({ text: "jobs:\n  t:\n    steps:\n      - run: node run --app a -- vitest run --config ${{ needs.dynamic.config }}\n", source: "ci.yml", app: "a" });
  expect(selectedInvocation({ input: command, app: "a" }).tokens.join(" ")).toContain("${{");
  expect(() => workflowCommands({ text: "jobs:\n  t:\n    strategy:\n      matrix: '${{ fromJSON(needs.matrix) }}'\n", source: "ci.yml", app: "a" })).toThrow("finite");
});

it("applies cartesian matrix exclusions without replaying a foreign row", () => {
  const commands = workflowCommands({ text: "jobs:\n  t:\n    strategy:\n      matrix:\n        app: [a, b]\n        platform: [node, worker]\n        exclude: [{app: a, platform: worker}]\n    steps:\n      - run: node run --app ${{ matrix.app }} -- vitest --config ${{ matrix.platform }}.config.ts\n", source: "ci.yml", app: "a" });
  expect(commands).toHaveLength(1);
  expect(commands[0].command).toContain("node.config.ts");
});

it("merges matrix include overrides into the original invocation and keeps step environment", () => {
  const commands = workflowCommands({ text: `jobs:
  t:
    strategy:
      matrix:
        app: [a, b]
        include: [{app: a, config: actual.config.ts}]
    steps:
      - if: matrix.app != 'b'
        env: {XSAAS_APP: "\${{ matrix.app }}", INPUT_KIND: selected}
        run: node run --app "$XSAAS_APP" -- vitest --config \${{ matrix.config }}
`, source: "ci.yml", app: "a" });
  expect(commands).toHaveLength(1);
  expect(commands[0].command).toContain("actual.config.ts");
  expect(commands[0].env).toMatchObject({ XSAAS_APP: "a", INPUT_KIND: "selected" });
});

it("separates command invocations while preserving quoted paths and scripts", () => {
  expect(commandSegments('node run --app a -- vitest --config "nested space.config.ts" && node run --app b -- node -e \'console.log("a;b")\'\nnode run --app a -- node builder')).toEqual([
    'node run --app a -- vitest --config "nested space.config.ts"',
    'node run --app b -- node -e \'console.log("a;b")\'',
    "node run --app a -- node builder",
  ]);
  expect(() => workflowCommands({ source: "ci.yml", app: "a", text: "jobs:\n  t:\n    steps:\n      - if: contains(matrix.apps, 'a')\n        run: vitest\n" })).toThrow("Unresolved workflow");
});

it("recognizes tool execution only at the real launcher and supervisor command boundary", () => {
  const prefix = ["node", APPLICATION_LAUNCHER, "--app", "a", "--"];
  expect(launchedCommand({ tokens: [...prefix, "node", "scripts/checks/run.mjs", "--unit", "90", "vitest", "run"] })).toEqual(["vitest", "run"]);
  expect(launchedCommand({ tokens: [...prefix, "echo", "vitest", "--config", "uninvoked.config.ts"] })[0]).toBe("echo");
  expect(launchedCommand({ tokens: ["node", "unrelated.mjs", "--app", "a", "vitest"] })).toEqual([]);
});

it("distinguishes Node entries, option values and script arguments", () => {
  expect(nodeSourceArguments({ tokens: ["node", "--conditions=react-server", "actual.mjs", "uncalled.mjs"] })).toEqual({ index: 2, files: ["actual.mjs"], testMode: false });
  expect(nodeSourceArguments({ tokens: ["node", "actual.mjs", "--test", "uncalled.mjs"] })).toEqual({ index: 1, files: ["actual.mjs"], testMode: false });
  expect(nodeSourceArguments({ tokens: ["node", "--test", "--test-name-pattern", "fake.mjs", "first.test.mjs", "second.test.mjs"] })).toEqual({ index: 4, files: ["first.test.mjs", "second.test.mjs"], testMode: true });
  expect(nodeSourceArguments({ tokens: ["node", "-e", "console.log('anything')", "uninvoked.mjs"] })).toBeNull();
  expect(() => nodeSourceArguments({ tokens: ["node", "--unknown-option", "uninvoked.mjs"] })).toThrow("Unmodeled");
  expect(() => nodeSourceArguments({ tokens: ["node", "--test"] })).toThrow("explicit source inputs");
  expect(() => nodeSourceArguments({ tokens: ["node", "--test", "$UNKNOWN"] })).toThrow("explicit source inputs");
});
