import { execFileSync, spawnSync } from "node:child_process";
import { copyFile, mkdir, mkdtemp, readFile, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { parseEnv } from "node:util";

import { afterEach, describe, expect, test } from "vitest";

import { getConfigDefinitions } from "@xsaas/app/config/definitions.ts";
import { stripeSetupEnvKeys } from "../../commands/stripe-setup.mjs";
import { resolveApplicationContext } from "../../application/context.mjs";
import { applicationEnvironment } from "../../application/launcher.mjs";

const APPLICATION = resolveApplicationContext();
const SCRIPT = fileURLToPath(new URL("../env-example.ts", import.meta.url));
const COMMAND_TIMEOUT_MS = 15_000;
const DIRECTORIES = [];

afterEach(async () => {
  for (const directory of DIRECTORIES.splice(0)) {
    await rm(directory, { recursive: true, force: true });
  }
});

describe("environment example projection", () => {
  test("covers every fixed input and current fork catalog price with blank active values", async () => {
    const definitions = getConfigDefinitions({ priceKeys: stripeSetupEnvKeys() });
    execFileSync(process.execPath, [SCRIPT, "--check"], { cwd: APPLICATION.repoRoot, env: applicationEnvironment({ context: APPLICATION }), timeout: COMMAND_TIMEOUT_MS });
    const rendered = await readFile(APPLICATION.envExamplePath, "utf8");
    const names = [...rendered.matchAll(/^(?:# )?([A-Za-z_][A-Za-z0-9_]*)=/gm)].map((match) => match[1]);
    expect(new Set(names).size).toBe(definitions.length);
    for (const definition of definitions) {
      expect(names).toContain(definition.name);
    }
    expect(Object.values(parseEnv(rendered)).every((value) => value === "")).toBe(true);
    const localOrigin = `http://localhost:${APPLICATION.ports.host}`;
    expect(rendered).toContain(`${localOrigin}/api/auth/callback/google`);
    expect(rendered).toContain(`${localOrigin}/api/auth/callback/github`);
    expect(rendered).toContain(`node packages/tooling/src/application/command.mjs --app ${APPLICATION.id} setup --check`);
    expect(rendered).toContain(`node packages/tooling/src/application/command.mjs --app ${APPLICATION.id} config:generate`);
    expect(rendered).not.toContain("pnpm run setup");
  });

  test("check fails on stale content without rewriting; generation ignores environment credentials", async () => {
    const fixture = await isolatedApplication();
    const original = await readFile(APPLICATION.envExamplePath, "utf8");
    const env = applicationEnvironment({ context: fixture, env: { ...process.env, STRIPE_SECRET_KEY: "private-sentinel", SETUP_ADMIN_PASSWORD: "private-sentinel" } });
    const options = { cwd: fixture.repoRoot, env, timeout: COMMAND_TIMEOUT_MS };
    await writeFile(join(fixture.hostRoot, ".env"), "GOOGLE_CLIENT_SECRET=private-sentinel\n");
    await writeFile(fixture.envExamplePath, "stale-example\n");
    const stale = spawnSync(process.execPath, [SCRIPT, "--check"], { ...options, encoding: "utf8" });
    expect(stale.status).toBe(1);
    expect(stale.stderr).toContain(".env.example is stale");
    expect(await readFile(fixture.envExamplePath, "utf8")).toBe("stale-example\n");
    execFileSync(process.execPath, [SCRIPT], options);
    const generated = await readFile(fixture.envExamplePath, "utf8");
    expect(generated).not.toContain("private-sentinel");
    const localOrigin = `http://localhost:${fixture.ports.host}`;
    expect(generated).toContain(`${localOrigin}/api/auth/callback/google`);
    expect(generated).toContain(`${localOrigin}/api/auth/callback/github`);
    expect(generated).toContain(`node packages/tooling/src/application/command.mjs --app ${fixture.id} setup --check`);
    execFileSync(process.execPath, [SCRIPT, "--check"], options);
    expect(await readFile(fixture.envExamplePath, "utf8")).toBe(generated);
    expect(await readFile(APPLICATION.envExamplePath, "utf8")).toBe(original);
  }, COMMAND_TIMEOUT_MS * 3);
});

async function isolatedApplication() {
  const root = await mkdtemp(join(tmpdir(), "setup-env-example-"));
  DIRECTORIES.push(root);
  const appRoot = join(root, "apps", APPLICATION.id);
  await mkdir(join(appRoot, "host"), { recursive: true });
  // Only this selected host's writable inputs are disposable; definitions and tooling stay native.
  await Promise.all([
    copyFile(join(APPLICATION.appRoot, "package.json"), join(appRoot, "package.json")),
    symlink(APPLICATION.configRoot, join(appRoot, "config"), "dir"),
    symlink(join(APPLICATION.repoRoot, "packages"), join(root, "packages"), "dir"),
    symlink(join(APPLICATION.repoRoot, "node_modules"), join(root, "node_modules"), "dir"),
  ]);
  return resolveApplicationContext({ app: APPLICATION.id, root });
}
