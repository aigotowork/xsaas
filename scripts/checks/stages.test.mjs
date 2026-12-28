import { execFile } from "node:child_process";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { afterEach, expect, test } from "vitest";

const execute = promisify(execFile);
const ENTRY_URL = new URL("./stages.mjs", import.meta.url);
const directories = [];
afterEach(async () => {
  for (const directory of directories.splice(0)) {
    await rm(directory, { recursive: true, force: true });
  }
});

test("real steps finish in order, preserve both streams and report elapsed time", async () => {
  const root = await fixture();
  const state = join(root, "state");
  const result = await plan([
    step({ name: "write", code: "import {writeFileSync} from 'node:fs'; writeFileSync(" + JSON.stringify(state) + ", 'ready'); console.log('first output');" }),
    step({ name: "read", code: "import {readFileSync} from 'node:fs'; console.error(readFileSync(" + JSON.stringify(state) + ", 'utf8'));" }),
  ]);
  expect(result.code).toBe(0);
  expect(result.stdout).toContain("first output");
  expect(result.stderr).toContain("ready");
  expect(result.stderr).toMatch(/fixture\/write: exit 0 after \d+ms\n\[check-stage\] fixture\/read: starting/);
});

test("a failed step retains its exit code and does not run later work", async () => {
  const result = await plan([
    step({ name: "reject", code: "console.error('fixture rejection'); process.exitCode=7;" }),
    step({ name: "must-not-run", code: "console.log('unexpected follow-up');" }),
  ]);
  expect(result.code).toBe(7);
  expect(result.stderr).toContain("fixture rejection");
  expect(result.stderr).toMatch(/fixture\/reject: exit 7 after \d+ms/);
  expect(result.stdout).not.toContain("unexpected follow-up");
  expect(result.stderr).not.toContain("must-not-run");
});

test("an executable that cannot start is a failed stage with exit 127", async () => {
  const result = await plan([{ name: "missing", command: "__missing_stage_fixture_executable__", args: [] }]);
  expect(result.code).toBe(127);
  expect(result.stderr).toContain("ENOENT");
  expect(result.stderr).toMatch(/fixture\/missing: exit 127 after \d+ms/);
});

test("the typecheck entry preserves prerequisites and forwards literal compiler arguments", async () => {
  const root = await fixture();
  const bin = join(root, "bin");
  const log = join(root, "calls.jsonl");
  await mkdir(bin);
  // Isolated command fixtures verify orchestration; these are not repository gate results.
  const script = "#!/usr/bin/env node\nimport {appendFileSync} from 'node:fs'; import {basename} from 'node:path'; appendFileSync(" + JSON.stringify(log)
    + ", JSON.stringify({command:basename(process.argv[1]),args:process.argv.slice(2)})+'\\n');\n";
  await writeFile(join(bin, "tsrs"), script, { mode: 0o755 });
  const entry = join(root, "packages/tooling/src/application/command.mjs");
  await mkdir(join(root, "apps/fixture"), { recursive: true });
  await mkdir(join(entry, ".."), { recursive: true });
  await writeFile(join(root, "apps/fixture/package.json"), JSON.stringify({ xsaas: { id: "fixture" } }));
  await writeFile(entry, script);
  const argument = "config with space$(not-a-shell-command).json";
  await execute(process.execPath, [fileURLToPath(ENTRY_URL), "typecheck", argument, "--force"], {
    cwd: root, env: { ...process.env, XSAAS_APP: "fixture", XSAAS_WORKSPACE_ROOT: root, PATH: bin + ":" + process.env.PATH }, timeout: 10_000,
  });
  expect((await readFile(log, "utf8")).trim().split("\n").map((line) => JSON.parse(line))).toEqual([
    { command: "command.mjs", args: ["--app", "fixture", "i18n:check"] },
    { command: "tsrs", args: ["--build", "--noEmit", join(root, "apps/fixture/tsconfig.json"), argument, "--force"] },
  ]);
});

test("real engineering gate preserves compiler failure and removes only app-owned environment", async () => {
  const root = await fixture();
  const bin = join(root, "bin");
  const output = join(root, "engineering.json");
  await mkdir(bin);
  await writeFile(join(bin, "tsrs"), "#!/usr/bin/env node\nimport{writeFileSync}from'node:fs';writeFileSync(" + JSON.stringify(output) + ",JSON.stringify({args:process.argv.slice(2),app:process.env.XSAAS_APP,appRoot:process.env.XSAAS_APP_ROOT,workspace:process.env.XSAAS_WORKSPACE_ROOT,options:process.env.NODE_OPTIONS}));process.exitCode=73;", { mode: 0o755 });
  const result = await execute(process.execPath, [fileURLToPath(ENTRY_URL), "engineering", "--force"], {
    cwd: root, env: { ...process.env, XSAAS_APP: "poison", XSAAS_APP_ROOT: "/poison", XSAAS_WORKSPACE_ROOT: root, NODE_OPTIONS: "--enable-source-maps", PATH: bin + ":" + process.env.PATH }, timeout: 10_000,
  }).catch((error) => error);
  expect(result.code).toBe(73);
  expect(JSON.parse(await readFile(output, "utf8"))).toEqual({ args: ["--build", "--noEmit", "tsconfig.engineering.json", "--force"], options: "--enable-source-maps" });
  expect(result.stderr).toContain("engineering/compiler: exit 73");
});

function step({ name, code }) {
  return { name, command: process.execPath, args: ["--input-type=module", "-e", code] };
}

async function plan(stages) {
  const source = "import {runStages} from " + JSON.stringify(ENTRY_URL.href) + "; process.exitCode=await runStages(" + JSON.stringify({ gate: "fixture", stages }) + ");";
  return execute(process.execPath, ["--input-type=module", "-e", source], { timeout: 10_000 })
    .then(({ stdout, stderr }) => ({ code: 0, stdout, stderr }))
    .catch((error) => ({ code: error.code, stdout: error.stdout, stderr: error.stderr }));
}

async function fixture() {
  const root = await mkdtemp(join(tmpdir(), "check-stages-fixture-"));
  directories.push(root);
  return root;
}
