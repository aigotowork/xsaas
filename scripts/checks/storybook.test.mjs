import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { test } from "vitest";
import { resolveApplicationContext } from "../../packages/tooling/src/application/context.mjs";
import { applicationEnvironment } from "../../packages/tooling/src/application/launcher.mjs";
import { STORYBOOK_SELECTION_ENV } from "../../tools/storybook/story-selection.mjs";

const entry = fileURLToPath(new URL("./storybook.mjs", import.meta.url));
const PARENT_ENV_PREFIX = "[storybook-parent] ";

test("exact route files limit child discovery while native filters and failure status pass through", () => {
  const inherited = process.env[STORYBOOK_SELECTION_ENV];
  usingFixture(({ root, invoke }) => {
    const files = ["apps/fixture/host/src/app/[locale]/(app)/subject.stories.tsx", "packages/ui/src/other.stories.ts"];
    for (const file of files) {
      mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
      writeFileSync(path.join(root, file), "export const Ready = {};\n");
    }
    const args = [...files, "--project", "desktop", "--testNamePattern", "Ready$", "--maxWorkers=1"];
    const result = invoke(args);
    assert.equal(result.status, 7);
    const child = JSON.parse(result.stdout);
    assert.deepEqual(JSON.parse(child.selection), files);
    assert.deepEqual(child.args, ["run", "--config", "vitest.storybook.config.ts", ...args]);
    assert.match(result.stderr, /Indexing 2 explicit story files/);
    assert.equal(process.env[STORYBOOK_SELECTION_ENV], inherited);
  });
});

for (const args of [[], ["subject"], ["--testNamePattern", "Ready.stories.tsx"]]) {
  test(`native selection ${JSON.stringify(args)} clears inherited internal narrowing`, () => {
    usingFixture(({ invoke }) => {
      const result = invoke(args);
      assert.equal(result.status, 7);
      assert.equal(JSON.parse(result.stdout).selection, null);
    });
  });
}

test("a missing explicit story fails before starting the native runner", () => {
  usingFixture(({ invoke }) => {
    const result = invoke(["src/missing.stories.tsx"]);
    assert.equal(result.status, 2);
    assert.equal(result.stdout, "");
    assert.match(result.stderr, /Guidance: scripts\/checks\/README.md/);
  });
});

test("duplicate explicit files fail before starting the native runner", () => {
  usingFixture(({ root, invoke }) => {
    mkdirSync(path.join(root, "packages/ui/src"), { recursive: true });
    writeFileSync(path.join(root, "packages/ui/src/subject.stories.tsx"), "export const Ready = {};\n");
    const result = invoke(["packages/ui/src/subject.stories.tsx", "./packages/ui/src/subject.stories.tsx"]);
    assert.equal(result.status, 2);
    assert.equal(result.stdout, "");
  });
});

test("the selected app owns the HTTPS deployment fixture only in the browser-test child", () => {
  usingFixture(({ root, environment, select, invoke }) => {
    for (const { app, origin } of [
      { app: "fixture", origin: "http://localhost:4316" },
      { app: "alternate", origin: "https://real-deployment.invalid" },
    ]) {
      select(app);
      environment.NEXT_PUBLIC_SITE_URL = origin;
      const result = invoke([]);
      assert.equal(result.status, 7);
      const child = JSON.parse(result.stdout);
      assert.equal(child.origin, `https://${app}.storybook.example.test`);
      assert.equal(child.app, app);
      assert.equal(child.appRoot, path.join(root, "apps", app));
      assert.equal(child.workspaceRoot, root);
      assert.equal(child.nodeOptions, environment.NODE_OPTIONS);
      const parentLine = result.stderr.split("\n").find((line) => line.startsWith(PARENT_ENV_PREFIX));
      assert.ok(parentLine, "Observe the runner environment after its native child closes.");
      const parent = JSON.parse(parentLine.slice(PARENT_ENV_PREFIX.length));
      assert.deepEqual(parent, {
        origin, app, appRoot: child.appRoot, workspaceRoot: root,
        nodeOptions: environment.NODE_OPTIONS, selection: environment[STORYBOOK_SELECTION_ENV],
      });
      assert.equal(environment.NEXT_PUBLIC_SITE_URL, origin);
    }
  });
});

test("missing application selection fails closed before starting browser tests", () => {
  usingFixture(({ select, invoke }) => {
    select();
    const result = invoke([]);
    assert.equal(result.status, 2);
    assert.equal(result.stdout, "");
    assert.match(result.stderr, /Select an application/);
    assert.match(result.stderr, /Guidance: scripts\/checks\/README.md/);
  });
});

test("native help and argument validation still run without selecting an application", () => {
  usingFixture(({ select, invoke }) => {
    select();
    const help = invoke(["--help"]);
    assert.equal(help.status, 7);
    assert.match(help.stdout, /Usage:/);
    const helpChild = JSON.parse(help.stdout.trim().split("\n").at(-1));
    assert.deepEqual(helpChild.args, ["run", "--config", "vitest.storybook.config.ts", "--help"]);
    const invalid = invoke(["--maxWorkers=1", "--maxWorkers=2"]);
    assert.equal(invalid.status, 2);
    assert.equal(invalid.stdout, "");
    assert.match(invalid.stderr, /Expected a single value/);
  });
});

function usingFixture(run) {
  const root = realpathSync(mkdtempSync(path.join(tmpdir(), "storybook-command-")));
  try {
    const bin = path.join(root, "bin");
    mkdirSync(bin);
    for (const app of ["fixture", "alternate"]) {
      const appRoot = path.join(root, "apps", app);
      mkdirSync(appRoot, { recursive: true });
      writeFileSync(path.join(appRoot, "package.json"), JSON.stringify({ private: true, type: "module", xsaas: { id: app } }));
    }
    const observationPath = path.join(root, "observe-parent.mjs");
    const environmentFields = `{origin:process.env.NEXT_PUBLIC_SITE_URL,app:process.env.XSAAS_APP,appRoot:process.env.XSAAS_APP_ROOT,workspaceRoot:process.env.XSAAS_WORKSPACE_ROOT,nodeOptions:process.env.NODE_OPTIONS,selection:process.env.${STORYBOOK_SELECTION_ENV} ?? null}`;
    writeFileSync(observationPath, `
if (process.argv[1] === ${JSON.stringify(entry)}) {
  process.once("exit", () => process.stderr.write(${JSON.stringify(PARENT_ENV_PREFIX)} + JSON.stringify(${environmentFields}) + "\\n"));
}
`);
    const observerOption = `--import=${pathToFileURL(observationPath).href}`;
    const environment = {
      ...process.env,
      PATH: bin + path.delimiter + process.env.PATH,
      NODE_OPTIONS: `${process.env.NODE_OPTIONS ?? ""} ${observerOption}`.trim(),
      [STORYBOOK_SELECTION_ENV]: '["src/stale.stories.tsx"]',
    };
    function select(app) {
      if (app === undefined) {
        delete environment.XSAAS_APP;
        delete environment.XSAAS_APP_ROOT;
        // Reach this runner's missing-target/help contract without the target-requiring preload.
        environment.NODE_OPTIONS = observerOption;
        return;
      }
      Object.assign(environment, applicationEnvironment({ context: resolveApplicationContext({ app, root }), env: environment }));
    }
    select("fixture");
    writeFileSync(path.join(bin, "vitest"), `#!/usr/bin/env node\nprocess.stdout.write(JSON.stringify({args:process.argv.slice(2),...${environmentFields}})); process.exitCode=7;\n`, { mode: 0o755 });
    run({
      root, environment, select,
      invoke(args) {
        return spawnSync(process.execPath, [entry, ...args], {
          cwd: root,
          env: environment,
          encoding: "utf8",
          timeout: 15_000,
        });
      },
    });
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}
