import { execFile } from "node:child_process";
import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { promisify } from "node:util";
import { expect, test } from "vitest";
import { discoverApplications, resolveApplicationContext } from "../../packages/tooling/src/application/context.mjs";
import { ENGINEERING_PROJECT } from "./stage-plan.mjs";

const execute = promisify(execFile);
const COMPILER = fileURLToPath(new URL("bin/tsrs", import.meta.resolve("tsrs/package.json")));

test("the solution selects every application and each target retains shared and verification source", async () => {
  const root = await mkdtemp(join(tmpdir(), "typecheck-discovery-"));
  const { API } = await import("typescript/sync");
  const api = new API();
  try {
    const application = resolveApplicationContext();
    const solution = JSON.parse(await readFile(join(application.repoRoot, "tsconfig.json"), "utf8"));
    expect(solution.references.map((entry) => entry.path).toSorted()).toEqual([
      ...discoverApplications({ root: application.repoRoot }).map((entry) => `./apps/${entry.id}/tsconfig.json`),
      `./${ENGINEERING_PROJECT}`,
    ].toSorted());
    const config = JSON.parse(await readFile(join(application.appRoot, "tsconfig.json"), "utf8"));
    const owned = ["apps/fixture/client/src/owned.ts", "apps/fixture/admin/src/owned.ts", "apps/fixture/host/src/owned.ts", "apps/fixture/host/src/app/.well-known/change-password/route.ts", "apps/fixture/host/src/app/.well-known/security.txt/route.ts", "apps/fixture/generated/browser/owned.ts", "scripts/check.ts", "tools/check.ts", "tests/check.ts", "packages/ui/src/index.ts", "tools/storybook/main.ts", "vitest.unit.config.ts"];
    const artifacts = ["tmp/diagnostic/source.ts", "apps/fixture/.build/host/index.d.ts", "apps/fixture/.cache/temp.ts", "apps/fixture/clients/sdk/src/index.ts", "packages/ui/dist/index.d.ts", "packages/ui/node_modules/dependency/index.ts"];
    for (const filename of [...owned, ...artifacts]) {
      await mkdir(join(root, filename, ".."), { recursive: true });
      await writeFile(join(root, filename), "export {};\n");
    }
    await mkdir(join(root, "packages/tooling"), { recursive: true });
    await writeFile(join(root, "packages/tooling/tsconfig.base.json"), await readFile(join(application.repoRoot, "packages/tooling/tsconfig.base.json")));
    await writeFile(join(root, "apps/fixture/tsconfig.json"), JSON.stringify(config));
    const files = new Set(api.parseConfigFile(join(root, "apps/fixture/tsconfig.json")).fileNames);
    for (const filename of owned) {
      expect({ filename, included: files.has(join(root, filename)) }).toEqual({ filename, included: true });
    }
    for (const filename of artifacts) {
      expect({ filename, included: files.has(join(root, filename)) }).toEqual({ filename, included: false });
    }
  } finally {
    api.close();
    await rm(root, { recursive: true, force: true });
  }
});

test("real engineering compiler rejects app-private imports despite ambient selection and an owned preload", async () => {
  const root = await mkdtemp(join(tmpdir(), "engineering-compiler-"));
  const sourceRoot = fileURLToPath(new URL("../../", import.meta.url));
  const entry = fileURLToPath(new URL("./stages.mjs", import.meta.url));
  const marker = join(root, "borrowed-app-hook");
  const hook = join(root, "packages/tooling/src/application/register.mjs");
  const env = {
    ...process.env, XSAAS_APP: "poison", XSAAS_APP_ROOT: join(root, "apps/poison"), XSAAS_WORKSPACE_ROOT: root,
    NODE_OPTIONS: `--enable-source-maps --import=${pathToFileURL(hook).href}`,
    PATH: join(sourceRoot, "node_modules/.bin") + ":" + process.env.PATH,
  };
  async function check() {
    return execute(process.execPath, [entry, "engineering"], { cwd: root, env, timeout: 20_000 })
      .then(({ stdout, stderr }) => ({ exitCode: 0, output: stdout + stderr }))
      .catch((error) => ({ exitCode: error.code, output: `${error.stdout}\n${error.stderr}` }));
  }
  try {
    for (const directory of ["tools/lint", "apps/poison", "packages/tooling/src/application"]) {
      await mkdir(join(root, directory), { recursive: true });
    }
    await writeFile(join(root, "packages/tooling/tsconfig.base.json"), await readFile(join(sourceRoot, "packages/tooling/tsconfig.base.json")));
    await writeFile(join(root, ENGINEERING_PROJECT), await readFile(join(sourceRoot, ENGINEERING_PROJECT)));
    await writeFile(hook, `import {writeFileSync} from 'node:fs'; if (process.argv[1].includes('tsrs')) { writeFileSync(${JSON.stringify(marker)}, 'borrowed'); throw new Error('selected hook leaked'); }`);
    await writeFile(join(root, "apps/poison/private.ts"), "export const privateValue = 1;");
    const subject = join(root, "tools/lint/subject.ts");
    await writeFile(subject, "export const own: number = 1;");
    expect((await check()).exitCode).toBe(0);
    await writeFile(subject, "import { privateValue } from '@xsaas/app/private.ts'; export const own = privateValue;");
    expect(await check()).toMatchObject({ exitCode: 2, output: expect.stringContaining("TS2307") });
    expect(await readdir(root)).not.toContain("borrowed-app-hook");
    await writeFile(subject, "export const own: number = 1;");
    expect((await check()).exitCode).toBe(0);
    expect(await readdir(join(root, "tools/lint"))).not.toContain("subject.js");
  } finally {
    await rm(root, { recursive: true, force: true });
  }
}, 60_000);

test("native build cache skips unchanged work and retains source and dependency diagnostics", async () => {
  const root = await mkdtemp(join(tmpdir(), "typecheck-cache-"));
  const dependency = join(root, "node_modules", "fixture-package");
  const config = {
    compilerOptions: {
      target: "ES2024", module: "ESNext", moduleResolution: "bundler", strict: true,
      noEmit: true, incremental: true, skipLibCheck: true, types: [],
    },
    include: ["*.ts"],
  };

  async function check() {
    return execute(process.execPath, [COMPILER, "--build", "--noEmit", "--extendedDiagnostics", root], { timeout: 20_000 })
      .then(({ stdout }) => ({ exitCode: 0, output: stdout }))
      .catch((error) => ({ exitCode: error.code, output: `${error.stdout}\n${error.stderr}` }));
  }

  try {
    await mkdir(dependency, { recursive: true });
    await writeFile(join(root, "tsconfig.json"), JSON.stringify(config));
    await writeFile(join(root, "index.ts"), 'import { value } from "fixture-package"; export const result: string = value;\n');
    await writeFile(join(dependency, "package.json"), JSON.stringify({ name: "fixture-package", types: "index.d.ts" }));
    await writeFile(join(dependency, "index.d.ts"), "export declare const value: string;\n");
    expect((await check()).exitCode).toBe(0);
    const unchanged = await check();
    expect(unchanged.exitCode).toBe(0);
    expect(unchanged.output).toMatch(/^Files:\s+0$/m);
    expect(await readdir(root)).not.toContain("index.js");

    await writeFile(join(root, "added.ts"), "export const invalid: string = 123;\n");
    expect(await check()).toMatchObject({ exitCode: 2, output: expect.stringContaining("TS2322") });
    expect((await check()).exitCode).toBe(2);
    await rm(join(root, "added.ts"));
    expect((await check()).exitCode).toBe(0);

    await writeFile(join(dependency, "index.d.ts"), "export declare const value: number;\n");
    expect(await check()).toMatchObject({ exitCode: 2, output: expect.stringContaining("TS2322") });
    await writeFile(join(dependency, "index.d.ts"), "export declare const value: string;\n");
    expect((await check()).exitCode).toBe(0);

    await writeFile(join(dependency, "other.d.ts"), "export declare const value: number;\n");
    await writeFile(join(dependency, "package.json"), JSON.stringify({ name: "fixture-package", types: "other.d.ts" }));
    expect(await check()).toMatchObject({ exitCode: 2, output: expect.stringContaining("TS2322") });
  } finally {
    await rm(root, { recursive: true, force: true });
  }
}, 60_000);
