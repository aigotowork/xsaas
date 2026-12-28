import { globSync } from "node:fs";
import { rm } from "node:fs/promises";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

import { runApplicationCommand } from "./command.mjs";
import { launcher } from "./launcher.mjs";
import { parseWranglerConfig } from "../utils/parse-wrangler.mjs";

vi.mock("./launcher.mjs", () => ({ launcher: vi.fn() }));
vi.mock("../utils/parse-wrangler.mjs", () => ({ parseWranglerConfig: vi.fn() }));
vi.mock("node:fs", async (importOriginal) => ({ ...await importOriginal(), globSync: vi.fn() }));
vi.mock("node:fs/promises", async (importOriginal) => ({ ...await importOriginal(), rm: vi.fn() }));

const repoRoot = path.resolve("fixture-workspace");
const appRoot = path.join(repoRoot, "apps/selected");
const context = {
  id: "selected", repoRoot, appRoot,
  hostRoot: path.join(appRoot, "host"), clientRoot: path.join(appRoot, "client"), adminRoot: path.join(appRoot, "admin"),
  databaseRoot: path.join(appRoot, "database"), wranglerConfigPath: path.join(appRoot, "host/wrangler.jsonc"),
  envExamplePath: path.join(appRoot, "host/.env.example"), localStateRoot: path.join(appRoot, ".cache/cloudflare"),
  outputRoot: path.join(appRoot, ".build"), cacheRoot: path.join(appRoot, ".cache"),
  hostOutputRoot: path.join(appRoot, ".build/host"), ports: { host: 4870 },
};
const toolRoot = path.join(repoRoot, "packages/tooling/src");
const marker = "--caller-argument";

beforeEach(() => {
  vi.mocked(launcher).mockReset().mockResolvedValue(0);
  vi.mocked(rm).mockReset().mockResolvedValue(undefined);
  vi.mocked(globSync).mockReset().mockReturnValue(["packages/tests/consumer.test.mjs", "packages/tests/release.test.mjs"]);
  vi.mocked(parseWranglerConfig).mockReset().mockReturnValue({ d1_databases: [
    { binding: "OTHER_DB", database_name: "unrelated" }, { binding: "D1_DB", database_name: "selected-db" },
  ] });
  vi.stubEnv("APPLICATION_COMMAND_TEST", "inherited");
});
afterEach(() => vi.unstubAllEnvs());

describe("selected native application command routing", () => {
  test.each([
    ["setup", process.execPath, ["--conditions=react-server", "--use-env-proxy", path.join(toolRoot, "setup/index.ts")], undefined],
    ["config:check", process.execPath, [path.join(toolRoot, "setup/env-example.ts"), "--check"], undefined],
    ["stripe:checkout-recovery", process.execPath, [path.join(toolRoot, "promotion/stripe-sandbox/checkout-recovery/integration/run.ts")], undefined],
    ["test:checkout-recovery:bootstrap", process.execPath, [path.join(toolRoot, "promotion/stripe-sandbox/checkout-recovery/integration/phase.ts"), "--phase", "bootstrap"], undefined],
    ["test:checkout-recovery:journey", process.execPath, [path.join(toolRoot, "promotion/stripe-sandbox/checkout-recovery/integration/phase.ts"), "--phase", "journey"], undefined],
    ["openapi:generate", process.execPath, [path.join(toolRoot, "codegen/generate-openapi.mjs"), "--write"], undefined],
    ["build", process.execPath, ["scripts/checks/run.mjs", "600", process.execPath, "scripts/checks/stages.mjs", "build"], undefined],
    ["lint:fix", process.execPath, ["scripts/checks/run.mjs", "300", process.execPath, "scripts/checks/stages.mjs", "lint-fix"], undefined],
    ["lint:styles", process.execPath, ["scripts/checks/run.mjs", "300", process.execPath, "scripts/checks/stages.mjs", "styles"], undefined],
    ["bundle", "vinext", ["build"], context.hostRoot],
    ["dev:host", "vinext", ["dev"], context.hostRoot],
    ["dev:client", "vite", ["--config", path.join(context.clientRoot, "vite.config.ts")], context.clientRoot],
    ["build:admin", "vite", ["build", "--config", path.join(context.adminRoot, "vite.config.ts")], context.adminRoot],
    ["cf-typegen", "wrangler", ["types", "worker-configuration.d.ts", "--config", path.relative(context.hostRoot, context.wranglerConfigPath), "--env-file", path.relative(context.hostRoot, context.envExamplePath), "--strict-vars=false"], context.hostRoot],
  ])("preserves %s flags, selected cwd/environment and child exit", async (name, command, args, cwd) => {
    vi.mocked(launcher).mockResolvedValue(17);
    expect(await runApplicationCommand({ context, name, args: [marker] })).toBe(17);
    expect(launcher).toHaveBeenCalledExactlyOnceWith({ app: context.id, root: repoRoot, command, args: [...args, marker], cwd, env: { ...process.env } });
    expect(globSync).not.toHaveBeenCalled();
    expect(parseWranglerConfig).not.toHaveBeenCalled();
    expect(rm).not.toHaveBeenCalled();
  });

  test.each([
    ["generate", ["i18n/generate.mjs", "codegen/generate-server-actions.mjs", "codegen/generate-openapi.mjs", "codegen/generate-api-clients.mjs"]],
    ["generate:clients", ["codegen/generate-server-actions.mjs", "codegen/generate-api-clients.mjs"]],
    ["dev", ["i18n/generate.mjs", "i18n/check.mjs", "codegen/generate-server-actions.mjs", "commands/prepare-swagger-ui.mjs", "dev"]],
  ])("keeps %s child order and passes caller arguments to every child", async (name, children) => {
    expect(await runApplicationCommand({ context, name, args: [marker] })).toBe(0);
    const expected = children.map((entry) => entry === "dev" ? ["dev", marker] : [path.join(toolRoot, entry), ...(entry === "codegen/generate-openapi.mjs" ? ["--write"] : []), marker]);
    expect(vi.mocked(launcher).mock.calls.map(([input]) => input.args)).toEqual(expected);
  });

  test("awaits a sequence child and stops before subsequent work on failure", async () => {
    const first = Promise.withResolvers();
    vi.mocked(launcher).mockReturnValueOnce(first.promise);
    const pending = runApplicationCommand({ context, name: "generate" });
    expect(launcher).toHaveBeenCalledTimes(1);
    first.resolve(23);
    expect(await pending).toBe(23);
    expect(launcher).toHaveBeenCalledTimes(1);
  });

  test("only consumer tests enumerate their selected native test inputs", async () => {
    await runApplicationCommand({ context, name: "test:clients", args: [marker] });
    expect(globSync).toHaveBeenCalledExactlyOnceWith("packages/tests/*.test.mjs", { cwd: repoRoot });
    expect(launcher).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ command: process.execPath, args: ["scripts/checks/run.mjs", "120", process.execPath, "--test", "--test-concurrency=1", "packages/tests/consumer.test.mjs", "packages/tests/release.test.mjs", marker] }));
  });

  test("live deployment refuses a failed site preflight without launching deployment", async () => {
    vi.mocked(launcher).mockResolvedValueOnce(19);
    expect(await runApplicationCommand({ context, name: "deploy", args: [marker] })).toBe(19);
    expect(launcher).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ command: process.execPath, args: [path.join(toolRoot, "operations/check-deploy-site-url.mjs")] }));
  });

  test("live deployment follows preflight while production dry-run has no preflight", async () => {
    await runApplicationCommand({ context, name: "deploy", args: [marker] });
    expect(vi.mocked(launcher).mock.calls.map(([input]) => [input.command, input.args])).toEqual([
      [process.execPath, [path.join(toolRoot, "operations/check-deploy-site-url.mjs")]], ["vinext-cloudflare", ["deploy", marker]],
    ]);
    vi.mocked(launcher).mockClear();
    await runApplicationCommand({ context, name: "build:prod", args: [marker] });
    expect(launcher).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ command: "vinext-cloudflare", cwd: context.hostRoot, args: ["deploy", "--dry-run", marker] }));
  });

  test("preview builds with its local origin before consuming the built Worker", async () => {
    await runApplicationCommand({ context, name: "preview", args: [marker] });
    expect(launcher).toHaveBeenNthCalledWith(1, expect.objectContaining({ command: process.execPath, args: [path.join(toolRoot, "application/command.mjs"), "--app", context.id, "build"], env: { ...process.env, NEXT_PUBLIC_SITE_URL: "http://localhost:4970" } }));
    expect(launcher).toHaveBeenNthCalledWith(2, expect.objectContaining({ command: "wrangler", cwd: context.hostRoot, args: ["dev", "--config", path.join(context.hostOutputRoot, "server/wrangler.json"), "--port", "4970", "--persist-to", context.localStateRoot, marker] }));
    expect(launcher).toHaveBeenCalledTimes(2);
  });

  test.each(["preview", "check:startup", "deploy:dryrun"])("%s refuses before Wrangler when its build fails", async (name) => {
    vi.mocked(launcher).mockResolvedValueOnce(31);
    expect(await runApplicationCommand({ context, name })).toBe(31);
    expect(launcher).toHaveBeenCalledTimes(1);
    expect(vi.mocked(launcher).mock.calls[0][0].command).toBe(process.execPath);
  });

  test.each([0, 29])("reset awaits state removal and migration, then seeds only after exit 0 (migration %s)", async (migration) => {
    const events = [];
    vi.mocked(rm).mockImplementation(async (root) => {
      events.push(root);
    });
    vi.mocked(launcher).mockImplementation(async ({ args }) => {
      events.push(args[1]);
      return migration;
    });
    expect(await runApplicationCommand({ context, name: "reset", args: [marker] })).toBe(migration);
    expect(events).toEqual(migration === 0 ? [context.localStateRoot, "migrations", "execute"] : [context.localStateRoot, "migrations"]);
    expect(rm).toHaveBeenCalledExactlyOnceWith(context.localStateRoot, { recursive: true, force: true });
    expect(launcher).toHaveBeenNthCalledWith(1, expect.objectContaining({ cwd: context.hostRoot, args: ["d1", "migrations", "apply", "selected-db", "--local", "--config", context.wranglerConfigPath, "--persist-to", context.localStateRoot] }));
    for (const [input] of vi.mocked(launcher).mock.calls) {
      expect(input.args).not.toContain(marker);
    }
  });

  test("seed uses D1_DB rather than the first binding, and missing D1_DB refuses before launch", async () => {
    await runApplicationCommand({ context, name: "db:seed", args: [marker] });
    expect(parseWranglerConfig).toHaveBeenCalledExactlyOnceWith({ context });
    expect(launcher).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ command: "wrangler", cwd: context.hostRoot, args: ["d1", "execute", "selected-db", "--file", path.join(context.databaseRoot, "seed.sql"), "--local", "--config", context.wranglerConfigPath, "--persist-to", context.localStateRoot, marker] }));
    vi.mocked(launcher).mockClear();
    vi.mocked(parseWranglerConfig).mockReturnValue({ d1_databases: [{ binding: "OTHER_DB", database_name: "unrelated" }] });
    await expect(runApplicationCommand({ context, name: "db:migrate:dev" })).rejects.toThrow(`Application ${context.id} has no D1_DB binding.`);
    expect(launcher).not.toHaveBeenCalled();
  });

  test("clean awaits output removal before cache removal", async () => {
    const removed = Promise.withResolvers();
    vi.mocked(rm).mockReturnValueOnce(removed.promise);
    const pending = runApplicationCommand({ context, name: "clean" });
    expect(rm).toHaveBeenCalledExactlyOnceWith(context.outputRoot, { recursive: true, force: true });
    removed.resolve();
    expect(await pending).toBe(0);
    expect(rm).toHaveBeenNthCalledWith(2, context.cacheRoot, { recursive: true, force: true });
    expect(launcher).not.toHaveBeenCalled();
  });

  test("unknown commands refuse before any unrelated IO", async () => {
    await expect(runApplicationCommand({ context, name: "unknown-command" })).rejects.toThrow("Unknown application command: unknown-command");
    expect(launcher).not.toHaveBeenCalled();
    expect(globSync).not.toHaveBeenCalled();
    expect(parseWranglerConfig).not.toHaveBeenCalled();
    expect(rm).not.toHaveBeenCalled();
  });
});
