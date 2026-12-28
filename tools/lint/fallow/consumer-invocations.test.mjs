import { copyFile, mkdir, mkdtemp, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, expect, test } from "vitest";
import { invokedConsumerSpecs } from "./consumer-invocations.mjs";
import { workflowCommands } from "./consumer-commands.mjs";

const SOURCE = fileURLToPath(new URL("../../../", import.meta.url));
const directories = [];
afterEach(async () => {
  for (const directory of directories.splice(0)) {
    await rm(directory, { recursive: true, force: true });
  }
});

async function fixture() {
  const root = await mkdtemp(path.join(tmpdir(), "consumer-role-plan-"));
  directories.push(root);
  for (const file of ["packages/tooling/src/application/command-plan.mjs", "packages/tooling/src/application/context.mjs", "packages/tooling/src/promotion/stripe-sandbox/child-inputs.mjs", "packages/tooling/src/promotion/stripe-sandbox/checkout-recovery/integration/phase-plan.mjs", "packages/tooling/src/setup/ui/build-inputs.mjs", "tools/trace-performance/viewer/inputs.mjs", "tools/lint/fallow/vinext-inputs.mjs", "scripts/checks/stage-plan.mjs"]) {
    await mkdir(path.dirname(path.join(root, file)), { recursive: true });
    await copyFile(path.join(SOURCE, file), path.join(root, file));
  }
  for (const file of ["tools/neutral.mjs", "packages/tooling/src/application/command.mjs", "packages/tooling/src/promotion/stripe-sandbox/run.mjs", "packages/tooling/src/promotion/stripe-sandbox/catalog-fixture.mjs", "packages/tooling/src/promotion/stripe-sandbox/inspect-events.mjs", "packages/tooling/src/promotion/stripe-sandbox/subscription-renewal/integration/unit.config.mts", "packages/tooling/src/promotion/stripe-sandbox/subscription-renewal/integration/helper-import.config.mts", "actual.config.mjs", "overridden.config.mjs"]) {
    await mkdir(path.dirname(path.join(root, file)), { recursive: true });
    await writeFile(path.join(root, file), "throw new Error('source must never execute');");
  }
  await writeFile(path.join(root, "package.json"), JSON.stringify({ type: "module", scripts: { neutral: "node tools/neutral.mjs", sandbox: "node packages/tooling/src/application/command.mjs --app a stripe:sandbox" } }));
  await mkdir(path.join(root, "apps/a"), { recursive: true });
  await writeFile(path.join(root, "apps/a/package.json"), JSON.stringify({ xsaas: { id: "a" } }));
  await symlink(path.join(SOURCE, "node_modules"), path.join(root, "node_modules"), "dir");
  return root;
}

function input(command) {
  return { source: "package.json", command, cwd: ".", env: {} };
}

test("selected Vinext calls consume their actual native config without running factories or hooks", async () => {
  const root = await fixture();
  const hostRoot = path.join(root, "apps/a/host");
  await mkdir(hostRoot, { recursive: true });
  for (const file of ["vite.config.ts", "override.mts", "private.ts"]) {
    await writeFile(path.join(hostRoot, file), "throw new Error('must not execute configs, plugins or builders');");
  }
  const application = { id: "a", repoRoot: root, appRoot: path.join(root, "apps/a"), hostRoot };
  const options = { root, application, nativeContext: { kind: "application", namespace: "apps/a" }, contexts: { a: { kind: "application", namespace: "apps/a" }, b: { kind: "application", namespace: "apps/b" } } };
  const dependencies = new Set();
  const calls = [input("node packages/tooling/src/application/command.mjs --app a bundle")];
  const actual = await invokedConsumerSpecs({ ...options, commands: calls, dependencies });
  expect(actual.map(({ producer }) => producer)).toEqual(["packages/tooling/src/application/command.mjs", "apps/a/host/vite.config.ts"]);
  expect(actual[1]).toMatchObject({ cwd: "apps/a/host", include: ["apps/a/host/vite.config.ts"], exports: { "apps/a/host/vite.config.ts": ["default"] } });
  expect(dependencies).toContain(path.join(root, "tools/lint/fallow/vinext-inputs.mjs"));
  expect(dependencies).not.toContain(path.join(hostRoot, "private.ts"));
  const overridden = await invokedConsumerSpecs({ ...options, commands: [input("node packages/tooling/src/application/command.mjs --app a dev:host --config=override.mts")], dependencies: new Set() });
  expect(overridden.at(-1).producer).toBe("apps/a/host/override.mts");
  for (const commands of [[], [input("node packages/tooling/src/application/command.mjs --app b bundle")]]) {
    expect(await invokedConsumerSpecs({ ...options, commands, dependencies: new Set() })).toEqual([]);
  }
  const help = await invokedConsumerSpecs({ ...options, commands: [input("node packages/tooling/src/application/command.mjs --app a bundle --help")], dependencies: new Set() });
  expect(help.some(({ producer }) => producer.endsWith("vite.config.ts"))).toBe(false);
});

test("native Vinext discovery preserves precedence and refuses missing, computed, foreign and aliased configs", async () => {
  const root = await fixture();
  const hostRoot = path.join(root, "apps/a/host");
  await mkdir(hostRoot, { recursive: true });
  await mkdir(path.join(root, "apps/b/host"), { recursive: true });
  for (const file of ["apps/a/host/vite.config.mjs", "apps/a/host/vite.config.ts", "apps/b/host/vite.config.ts"]) {
    await writeFile(path.join(root, file), "throw new Error('must not execute');");
  }
  await symlink(path.join(root, "apps/b/host/vite.config.ts"), path.join(hostRoot, "alias.mts"));
  const application = { id: "a", repoRoot: root, appRoot: path.join(root, "apps/a"), hostRoot };
  const options = { root, application, nativeContext: { kind: "application", namespace: "apps/a" }, contexts: { a: { kind: "application", namespace: "apps/a" }, b: { kind: "application", namespace: "apps/b" } } };
  const prefix = "node packages/tooling/src/application/command.mjs --app a bundle";
  const actual = await invokedConsumerSpecs({ ...options, commands: [input(prefix)], dependencies: new Set() });
  expect(actual.at(-1).producer).toBe("apps/a/host/vite.config.mjs");
  for (const args of ["--config missing.ts", "--config $UNKNOWN", "--config alias.mts", "--config ../../b/host/vite.config.ts", "--config ../../../package.json", "--config ../../../package.json --config vite.config.ts", "$UNKNOWN", "--unknown-option"]) {
    await expect(invokedConsumerSpecs({ ...options, commands: [input(prefix + " " + args)], dependencies: new Set() })).rejects.toThrow();
  }
  await expect(invokedConsumerSpecs({ ...options, application: undefined, nativeContext: { kind: "repository" }, commands: [{ ...input("vinext build"), cwd: "apps/a/host" }], dependencies: new Set() })).rejects.toThrow("another application context");
});

test("neutral invocation ignores selected operations and never uses P or module definitions as calls", async () => {
  const root = await fixture();
  const dependencies = new Set();
  const loads = await invokedConsumerSpecs({ root, commands: [input("pnpm run neutral"), input("pnpm run sandbox")], nativeContext: { kind: "repository" }, dependencies });
  expect(loads.map(({ producer }) => producer)).toEqual(["tools/neutral.mjs"]);
  expect(dependencies).toContain(path.join(root, "packages/tooling/src/application/command-plan.mjs"));
  await expect(invokedConsumerSpecs({ root, commands: [input("node packages/tooling/src/promotion/stripe-sandbox/run.mjs")], nativeContext: { kind: "repository" }, dependencies: new Set() })).rejects.toThrow("canonical application launcher");
});

test("selected operation consumes the real shared child plan and rejects another app", async () => {
  const root = await fixture();
  const dependencies = new Set();
  const application = { id: "a", repoRoot: root, appRoot: path.join(root, "apps/a") };
  const loads = await invokedConsumerSpecs({ root, commands: [input("pnpm run sandbox"), input("pnpm run neutral")], nativeContext: { kind: "application", namespace: "apps/a" }, application, dependencies });
  expect(loads.map(({ producer }) => producer)).toEqual([
    "packages/tooling/src/application/command.mjs", "packages/tooling/src/promotion/stripe-sandbox/run.mjs",
    "packages/tooling/src/promotion/stripe-sandbox/catalog-fixture.mjs", "packages/tooling/src/promotion/stripe-sandbox/inspect-events.mjs",
  ]);
  expect(dependencies).toContain(path.join(root, "packages/tooling/src/promotion/stripe-sandbox/child-inputs.mjs"));
  expect(await invokedConsumerSpecs({ root, commands: [input("pnpm run sandbox")], nativeContext: { kind: "application", namespace: "apps/b" }, application: { ...application, id: "b" }, dependencies: new Set() })).toEqual([]);
});

test("actual config overrides and missing or computed inputs retain honest refusal", async () => {
  const root = await fixture();
  const options = { root, nativeContext: { kind: "repository" }, dependencies: new Set() };
  const loads = await invokedConsumerSpecs({ ...options, commands: [input("vitest run --config overridden.config.mjs --config=actual.config.mjs")] });
  expect(loads[0].producer).toBe("actual.config.mjs");
  await expect(invokedConsumerSpecs({ ...options, commands: [input("vitest --config $UNKNOWN")] })).rejects.toThrow("explicit");
  await expect(invokedConsumerSpecs({ ...options, commands: [input("vitest --config missing.config.mjs")] })).rejects.toThrow("does not exist");
  expect(await invokedConsumerSpecs({ ...options, commands: [] })).toEqual([]);
});

test("a selected lint caller does not turn a neutral loader into application execution", async () => {
  const root = await fixture();
  for (const file of ["scripts/checks/run.mjs", "scripts/checks/stages.mjs", "tools/lint/governance/diagnostics.mjs", "stylelint.config.mjs"]) {
    await mkdir(path.dirname(path.join(root, file)), { recursive: true });
    await writeFile(path.join(root, file), "throw new Error('planning must not execute a command/config');");
  }
  const commands = [input("node packages/tooling/src/application/command.mjs --app a lint:styles")];
  const dependencies = new Set();
  const neutral = await invokedConsumerSpecs({ root, commands, dependencies, nativeContext: { kind: "repository" }, contexts: { app: { kind: "application", namespace: "apps/a" } } });
  expect(neutral.map(({ producer }) => producer)).toEqual(["tools/lint/governance/diagnostics.mjs", "stylelint.config.mjs"]);
  const application = { id: "a", repoRoot: root, appRoot: path.join(root, "apps/a") };
  const selected = await invokedConsumerSpecs({ root, commands, application, dependencies: new Set(), nativeContext: { kind: "application", namespace: "apps/a" } });
  expect(selected.some(({ producer }) => producer === "stylelint.config.mjs")).toBe(false);
  await expect(invokedConsumerSpecs({ root, commands, dependencies: new Set(), nativeContext: { kind: "repository" }, contexts: {} })).rejects.toThrow("canonical program role");
});

test("native lint config overrides select only the actual loader and plugin default export", async () => {
  const root = await fixture();
  const options = { root, nativeContext: { kind: "repository" }, dependencies: new Set() };
  await mkdir(path.join(root, "lint"), { recursive: true });
  await writeFile(path.join(root, "lint/actual.json"), JSON.stringify({ jsPlugins: ["../tools/neutral.mjs"] }));
  const calls = [input("stylelint --config overridden.config.mjs --config=actual.config.mjs"), input("oxlint --config missing.json -c lint/actual.json")];
  const loads = await invokedConsumerSpecs({ ...options, commands: calls });
  expect(loads.map(({ producer, exports }) => ({ producer, exports }))).toEqual([
    { producer: "actual.config.mjs", exports: { "actual.config.mjs": ["default"] } },
    { producer: "tools/neutral.mjs", exports: { "tools/neutral.mjs": ["default"] } },
  ]);
  expect(options.dependencies).toContain(path.join(root, "lint/actual.json"));
  await writeFile(path.join(root, "lint/local.json"), JSON.stringify({ jsPlugins: [{ name: "local", specifier: "./local.mjs" }] }));
  await writeFile(path.join(root, "lint/local.mjs"), "throw new Error('plugin must not execute');");
  const local = await invokedConsumerSpecs({ ...options, commands: [input("oxlint -c lint/local.json")] });
  expect(local.map(({ producer, exports }) => ({ producer, exports }))).toEqual([
    { producer: "lint/local.mjs", exports: { "lint/local.mjs": ["default"] } },
  ]);
  await expect(invokedConsumerSpecs({ ...options, commands: [input("stylelint --config $UNKNOWN")] })).rejects.toThrow("explicit");
  await expect(invokedConsumerSpecs({ ...options, commands: [input("oxlint --config")] })).rejects.toThrow("explicit");
});

test("relative native lint plugins reject escapes, unresolved inputs and canonical aliases", async () => {
  const root = await fixture();
  const outside = await fixture();
  await mkdir(path.join(root, "lint"), { recursive: true });
  await symlink(path.join(outside, "tools/neutral.mjs"), path.join(root, "lint/foreign.mjs"));
  await symlink(path.join(root, "tools/neutral.mjs"), path.join(root, "lint/alias.mjs"));
  const options = { root, nativeContext: { kind: "repository" }, dependencies: new Set(), commands: [input("oxlint -c lint/actual.json")] };
  for (const file of ["neutral-plugin", path.join(root, "tools/neutral.mjs"), "../tools/missing.mjs", path.relative(path.join(root, "lint"), path.join(outside, "tools/neutral.mjs")), "./foreign.mjs", "./alias.mjs", "../tools/"]) {
    await writeFile(path.join(root, "lint/actual.json"), JSON.stringify({ jsPlugins: [file] }));
    await expect(invokedConsumerSpecs(options)).rejects.toThrow();
  }
  await writeFile(path.join(outside, "oxlint.json"), JSON.stringify({ jsPlugins: [] }));
  await symlink(path.join(outside, "oxlint.json"), path.join(root, "lint/foreign.json"));
  await expect(invokedConsumerSpecs({ ...options, commands: [input("oxlint -c lint/foreign.json")] })).rejects.toThrow("canonical snapshot file");
});

test("native surface equals syntax and supervised shell argv preserve final overrides", async () => {
  const root = await fixture();
  const builder = "packages/tooling/src/codegen/build-api-clients.mjs";
  await mkdir(path.dirname(path.join(root, builder)), { recursive: true });
  await writeFile(path.join(root, builder), "throw new Error('must not build');");
  const application = { id: "a", repoRoot: root, appRoot: path.join(root, "apps/a") };
  const prefix = "node packages/tooling/src/application/command.mjs --app a ";
  const options = { root, application, nativeContext: { kind: "application", namespace: "apps/a" }, dependencies: new Set() };
  const loads = await invokedConsumerSpecs({ ...options, commands: [input(prefix + "build:clients --surface public --surface=admin")] });
  expect(loads.find(({ tool }) => tool === "api-clients").surface).toBe("admin");
  const shell = await invokedConsumerSpecs({ root, nativeContext: { kind: "repository" }, dependencies: new Set(), commands: [input(`sh -c 'stylelint --config overridden.config.mjs "$@"' -- --config=actual.config.mjs`)] });
  expect(shell.map(({ producer }) => producer)).toEqual(["actual.config.mjs"]);
  const testedBuilder = await invokedConsumerSpecs({ root, nativeContext: { kind: "repository" }, dependencies: new Set(), commands: [input(`node --test ${builder}`)] });
  expect(testedBuilder.map(({ tool, producer }) => ({ tool, producer }))).toEqual([{ tool: "command", producer: builder }]);
});

test("the actual workflow launcher and supervisor expand only native Node test inputs", async () => {
  const root = await fixture();
  for (const file of ["packages/tooling/src/application/run.mjs", "scripts/checks/run.mjs", "packages/tests/b.test.mjs", "packages/tests/a.test.mjs", "packages/tests/private.mjs"]) {
    await mkdir(path.dirname(path.join(root, file)), { recursive: true });
    await writeFile(path.join(root, file), "throw new Error('input discovery must never run tests');");
  }
  const text = "jobs:\n  tests:\n    strategy:\n      matrix:\n        app: [a, b]\n    steps:\n      - run: node packages/tooling/src/application/run.mjs --app ${{ matrix.app }} -- node scripts/checks/run.mjs 120 node --test --test-concurrency=1 packages/tests/*.test.mjs\n";
  await mkdir(path.join(root, ".github/workflows"), { recursive: true });
  await writeFile(path.join(root, ".github/workflows/native.yml"), text);
  const commands = workflowCommands({ text, source: ".github/workflows/native.yml", app: "a" });
  const dependencies = new Set();
  const application = { id: "a", repoRoot: root, appRoot: path.join(root, "apps/a") };
  const options = { root, commands, application, nativeContext: { kind: "application", namespace: "apps/a" } };
  const loads = await invokedConsumerSpecs({ ...options, dependencies });
  expect(loads.map(({ producer }) => producer)).toEqual([
    "packages/tooling/src/application/run.mjs", "scripts/checks/run.mjs", "packages/tests/a.test.mjs", "packages/tests/b.test.mjs",
  ]);
  for (const file of [".github/workflows/native.yml", "packages/tests/a.test.mjs", "packages/tests/b.test.mjs"]) {
    expect(dependencies).toContain(path.join(root, file));
  }
  expect(dependencies).not.toContain(path.join(root, "packages/tests/private.mjs"));
  expect(await invokedConsumerSpecs({ ...options, nativeContext: { kind: "repository" }, dependencies: new Set() })).toEqual([]);
  const planned = await invokedConsumerSpecs({ ...options, dependencies: new Set(), commands: [input("node packages/tooling/src/application/command.mjs --app a test:clients")] });
  expect(planned.filter(({ producer }) => producer.startsWith("packages/tests/")).map(({ producer }) => producer))
    .toEqual(["packages/tests/a.test.mjs", "packages/tests/b.test.mjs"]);
});

test("quoted Node patterns use real cwd and preserve exact snapshot membership changes", async () => {
  const root = await fixture();
  await mkdir(path.join(root, "nested/tests"), { recursive: true });
  for (const file of ["a.test.mjs", "b.test.mjs", "private.mjs"]) {
    await writeFile(path.join(root, "nested/tests", file), "throw new Error('must not execute');");
  }
  const command = { ...input("node --test --test-name-pattern fake.mjs 'tests/*.test.mjs' tests/a.test.mjs"), cwd: "nested" };
  const options = { root, commands: [command], nativeContext: { kind: "repository" } };
  const firstDependencies = new Set();
  const first = await invokedConsumerSpecs({ ...options, dependencies: firstDependencies });
  expect(first.map(({ producer, include }) => ({ producer, include }))).toEqual([
    { producer: "nested/tests/a.test.mjs", include: ["nested/tests/a.test.mjs"] },
    { producer: "nested/tests/b.test.mjs", include: ["nested/tests/b.test.mjs"] },
  ]);
  await rm(path.join(root, "nested/tests/b.test.mjs"));
  await writeFile(path.join(root, "nested/tests/c.test.mjs"), "throw new Error('new snapshot member');");
  const nextDependencies = new Set();
  const next = await invokedConsumerSpecs({ ...options, dependencies: nextDependencies });
  expect(next.map(({ producer }) => producer)).toEqual(["nested/tests/a.test.mjs", "nested/tests/c.test.mjs"]);
  expect(nextDependencies).toContain(path.join(root, "nested/tests/c.test.mjs"));
  expect(nextDependencies).not.toContain(path.join(root, "nested/tests/b.test.mjs"));
  const script = await invokedConsumerSpecs({ ...options, dependencies: new Set(), commands: [input("node tools/neutral.mjs --test 'nested/tests/*.test.mjs'")] });
  expect(script.map(({ producer }) => producer)).toEqual(["tools/neutral.mjs"]);
});

test("Node test inputs refuse unmatched, computed, directory, escaping and symlink inputs", async () => {
  const root = await fixture();
  const outside = await fixture();
  await symlink(path.join(outside, "tools/neutral.mjs"), path.join(root, "foreign.test.mjs"));
  await symlink(path.join(root, "tools/neutral.mjs"), path.join(root, "alias.test.mjs"));
  const options = { root, nativeContext: { kind: "repository" }, dependencies: new Set() };
  for (const pattern of ["missing/*.test.mjs", "missing.test.mjs", "tools", "foreign*.test.mjs", "alias.test.mjs", path.relative(root, path.join(outside, "tools/neutral.mjs")), "tools/neutral.mjs $UNKNOWN"]) {
    await expect(invokedConsumerSpecs({ ...options, commands: [input(`node --test ${pattern}`)] })).rejects.toThrow();
  }
});

test("selected wizard uses its native HTML root without executing builders or private siblings", async () => {
  const root = await fixture();
  const directory = "packages/tooling/src/setup/ui";
  for (const file of ["index.ts", "assets.ts", "frontend/main.tsx", "frontend/relative.ts", "frontend/private.ts"]) {
    await mkdir(path.dirname(path.join(root, directory, file)), { recursive: true });
    await writeFile(path.join(root, directory, file), "throw new Error('must not run the wizard/build/plugins');");
  }
  const html = path.join(root, directory, "frontend/index.html");
  await writeFile(html, '<!-- <script type="module" src="missing.ts"></script> --><script src="/main.tsx" type="module"></script><script type=module src="./relative.ts"></script>');
  const command = input("node packages/tooling/src/application/command.mjs --app a setup:ui");
  const application = { id: "a", repoRoot: root, appRoot: path.join(root, "apps/a") };
  const dependencies = new Set();
  const options = { root, commands: [command], application, nativeContext: { kind: "application", namespace: "apps/a" } };
  const loads = await invokedConsumerSpecs({ ...options, dependencies });
  expect(loads.find(({ producer }) => producer === `${directory}/assets.ts`).include).toEqual([
    `${directory}/assets.ts`, `${directory}/frontend/main.tsx`, `${directory}/frontend/relative.ts`,
  ]);
  for (const file of ["build-inputs.mjs", "frontend/index.html", "frontend/main.tsx", "frontend/relative.ts"]) {
    expect(dependencies).toContain(path.join(root, directory, file));
  }
  expect(dependencies).not.toContain(path.join(root, directory, "frontend/private.ts"));
  for (const variant of [{ commands: [] }, { nativeContext: { kind: "repository" } }, { application: { ...application, id: "b" }, nativeContext: { kind: "application", namespace: "apps/b" } }]) {
    expect(await invokedConsumerSpecs({ ...options, ...variant, dependencies: new Set() })).toEqual([]);
  }
  await expect(invokedConsumerSpecs({ root, commands: [input(`node ${directory}/index.ts`)], nativeContext: { kind: "repository" }, dependencies: new Set() })).rejects.toThrow("canonical application launcher");
  for (const source of ["/missing.ts", "https://invalid.example/main.ts", "$DYNAMIC", "../../../../../../../outside.ts", "./alias.ts"]) {
    if (source === "./alias.ts") {
      await symlink(path.join(root, directory, "frontend/main.tsx"), path.join(root, directory, "frontend/alias.ts"));
    }
    await writeFile(html, `<script type="module" src="${source}"></script>`);
    await expect(invokedConsumerSpecs({ ...options, dependencies: new Set() })).rejects.toThrow();
  }
  await writeFile(html, '<script type="module">throw new Error("inline")</script>');
  await expect(invokedConsumerSpecs({ ...options, dependencies: new Set() })).rejects.toThrow("Unmodeled native HTML");
});

test("viewer native HTML uses the same bounded module loader under its own neutral root", async () => {
  const root = await fixture();
  const directory = "tools/trace-performance/viewer";
  for (const file of ["build.mjs", "vite.config.mts", "src/main.tsx", "src/private.ts"]) {
    await mkdir(path.dirname(path.join(root, directory, file)), { recursive: true });
    await writeFile(path.join(root, directory, file), "throw new Error('must not build or load viewer config');");
  }
  await writeFile(path.join(root, directory, "index.html"), '<script type="module" src="/src/main.tsx"></script>');
  const loads = await invokedConsumerSpecs({ root, commands: [input(`node ${directory}/build.mjs`)], nativeContext: { kind: "repository" }, dependencies: new Set() });
  expect(loads.at(-1)).toMatchObject({ producer: `${directory}/vite.config.mts`, include: [`${directory}/vite.config.mts`, `${directory}/src/main.tsx`], exports: { [`${directory}/vite.config.mts`]: ["default"] } });
});

test("Checkout source and local target operations keep distinct snapshot evidence", async () => {
  const root = await fixture();
  const target = await fixture();
  const directory = "packages/tooling/src/promotion/stripe-sandbox/checkout-recovery/integration";
  for (const snapshot of [root, target]) {
    for (const file of ["run.ts", "phase.ts", "bootstrap.config.ts", "journey.config.ts", "dormant.config.ts"]) {
      await writeFile(path.join(snapshot, directory, file), "throw new Error('only actual config consumers may load config');");
    }
  }
  const application = { id: "a", repoRoot: root, appRoot: path.join(root, "apps/a") };
  const options = { root, application, nativeContext: { kind: "application", namespace: "apps/a" } };
  const sourceDependencies = new Set();
  const source = await invokedConsumerSpecs({ ...options, dependencies: sourceDependencies, commands: [input(`node packages/tooling/src/application/command.mjs --app a stripe:checkout-recovery --project-dir ${target}`)] });
  expect(source.map(({ producer }) => producer)).toEqual(["packages/tooling/src/application/command.mjs", `${directory}/run.ts`, "packages/tooling/src/promotion/stripe-sandbox/catalog-fixture.mjs"]);
  expect(sourceDependencies).not.toContain(path.join(root, directory, "bootstrap.config.ts"));
  expect([...sourceDependencies].every((file) => !file.startsWith(target + path.sep))).toBe(true);
  for (const snapshot of [root, target]) {
    const dependencies = new Set();
    const loads = await invokedConsumerSpecs({ ...options, root: snapshot, application: { ...application, repoRoot: snapshot }, dependencies,
      commands: [input("node packages/tooling/src/application/command.mjs --app a test:checkout-recovery:journey")] });
    expect(loads.filter(({ tool }) => tool === "vitest").map(({ producer }) => producer)).toEqual([`${directory}/journey.config.ts`]);
    expect(dependencies).toContain(path.join(snapshot, directory, "phase-plan.mjs"));
    expect(dependencies).not.toContain(path.join(snapshot, directory, "bootstrap.config.ts"));
    expect(dependencies).not.toContain(path.join(snapshot, directory, "dormant.config.ts"));
  }
  const bootstrap = await invokedConsumerSpecs({ ...options, dependencies: new Set(), commands: [input("node packages/tooling/src/application/command.mjs --app a test:checkout-recovery:bootstrap")] });
  expect(bootstrap.filter(({ tool }) => tool === "vitest").map(({ producer }) => producer)).toEqual([`${directory}/bootstrap.config.ts`]);
  for (const variant of [{ commands: [] }, { nativeContext: { kind: "repository" } }, { application: { ...application, id: "b" }, nativeContext: { kind: "application", namespace: "apps/b" } }]) {
    expect(await invokedConsumerSpecs({ ...options, commands: [input("node packages/tooling/src/application/command.mjs --app a test:checkout-recovery:bootstrap")], ...variant, dependencies: new Set() })).toEqual([]);
  }
  await expect(invokedConsumerSpecs({ root, commands: [input(`node ${directory}/phase.ts --phase bootstrap`)], nativeContext: { kind: "repository" }, dependencies: new Set() })).rejects.toThrow("canonical application launcher");
  const tested = await invokedConsumerSpecs({ root, commands: [input(`node --test ${directory}/phase.ts`)], nativeContext: { kind: "repository" }, dependencies: new Set() });
  expect(tested.map(({ producer, tool }) => ({ producer, tool }))).toEqual([{ producer: `${directory}/phase.ts`, tool: "command" }]);
  await rm(path.join(target, directory, "journey.config.ts"));
  await expect(invokedConsumerSpecs({ ...options, root: target, application: { ...application, repoRoot: target }, dependencies: new Set(), commands: [input("node packages/tooling/src/application/command.mjs --app a test:checkout-recovery:journey")] })).rejects.toThrow();
});
