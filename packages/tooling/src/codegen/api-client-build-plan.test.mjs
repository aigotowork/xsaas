import { spawnSync } from "node:child_process";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, describe, expect, test } from "vitest";
import { resolveApplicationContext } from "../application/context.mjs";
import { apiClientBuildPlan } from "./api-client-build-plan.mjs";

const temporaryRoots = [];
const clientsRoot = path.join(tmpdir(), "unbuilt-client-plan-fixture", "clients");
const application = Object.freeze({ clientsRoot });
const IMPORT_TIMEOUT_MS = 5_000;

afterEach(async () => {
  for (const root of temporaryRoots.splice(0)) {
    await rm(root, { recursive: true, force: true });
  }
});

describe("API client builder input plan", () => {
  test("all selects public then admin source entries, declarations and original package assets", () => {
    const plan = apiClientBuildPlan({ application });
    expect(plan.map((input) => input.surface)).toEqual(["public", "admin"]);
    expect(plan.flatMap(({ sdk, cli }) => [sdk.entryPoints[0], cli.entryPoints[0]])).toEqual(
      ["sdk", "cli", "admin-sdk", "admin-cli"].map((name) => path.join(clientsRoot, name, "src/index.ts")),
    );
    for (const { sdk, cli } of plan) {
      expect(sdk.manifestPath).toBe(path.join(sdk.sourceRoot, "package.json"));
      expect(cli.manifestPath).toBe(path.join(cli.sourceRoot, "package.json"));
      expect(sdk.declarations).toEqual({ rootDir: path.join(sdk.sourceRoot, "src"), include: [path.join(sdk.sourceRoot, "src/**/*.ts")] });
      expect(sdk.files).toEqual(["README.md", "openapi.json"]);
      expect(cli.files).toEqual(["README.md", "COMMANDS.md"]);
    }
  });

  test.each(["public", "admin"])("%s credits only its selected SDK and CLI source inputs", (surface) => {
    const plan = apiClientBuildPlan({ application, surface });
    const prefix = surface === "public" ? "" : "admin-";
    expect(plan).toHaveLength(1);
    expect(plan[0].surface).toBe(surface);
    expect(plan.flatMap(({ sdk, cli }) => [...sdk.entryPoints, ...cli.entryPoints])).toEqual([
      path.join(clientsRoot, `${prefix}sdk/src/index.ts`),
      path.join(clientsRoot, `${prefix}cli/src/index.ts`),
    ]);
    expect(plan[0].cli).not.toHaveProperty("declarations");
  });

  test("the same application in two real snapshot contexts keeps its own unbuilt source inputs", async () => {
    const root = await mkdtemp(path.join(tmpdir(), "client-plan-snapshots-"));
    temporaryRoots.push(root);
    const plans = [];
    for (const snapshot of ["base", "head"]) {
      const repoRoot = path.join(root, snapshot);
      const appRoot = path.join(repoRoot, "apps/fixture");
      await mkdir(appRoot, { recursive: true });
      await writeFile(path.join(appRoot, "package.json"), JSON.stringify({ xsaas: { id: "fixture" } }));
      const context = resolveApplicationContext({ app: "fixture", root: repoRoot });
      const [input] = apiClientBuildPlan({ application: context, surface: "admin" });
      expect(input.sdk.entryPoints).toEqual([path.join(context.clientsRoot, "admin-sdk/src/index.ts")]);
      expect(input.cli.entryPoints).toEqual([path.join(context.clientsRoot, "admin-cli/src/index.ts")]);
      plans.push(input);
    }
    expect(plans[0].sdk.sourceRoot).not.toBe(plans[1].sdk.sourceRoot);
    expect(plans[0].cli.sourceRoot).not.toBe(plans[1].cli.sourceRoot);
  });

  test.each(["", "sdk", "PUBLIC", null])("rejects unsupported surface %s", (surface) => {
    expect(() => apiClientBuildPlan({ application, surface })).toThrow("--surface must be public, admin, or all.");
  });

  test.each([undefined, "", "relative/clients"])("rejects implicit or cwd-relative client root %s", (root) => {
    expect(() => apiClientBuildPlan({ application: { clientsRoot: root } })).toThrow("explicit absolute application.clientsRoot");
  });

  test("import and planning need no selector, manifest, builder, filesystem or build dependency", () => {
    const moduleUrl = new URL("./api-client-build-plan.mjs", import.meta.url).href;
    const result = spawnSync(process.execPath, ["--input-type=module", "--eval", `
      import { registerHooks } from "node:module";
      const [moduleUrl, clientsRoot] = process.argv.slice(1);
      registerHooks({
        resolve(specifier, context, nextResolve) {
          if (specifier !== moduleUrl && specifier !== "node:path") {
            throw new Error("Unexpected planning dependency: " + specifier);
          }
          return nextResolve(specifier, context);
        },
      });
      const { apiClientBuildPlan } = await import(moduleUrl);
      const plan = apiClientBuildPlan({ application: { clientsRoot }, surface: "public" });
      process.stdout.write(JSON.stringify(plan));
    `, moduleUrl, clientsRoot], {
      encoding: "utf8",
      timeout: IMPORT_TIMEOUT_MS,
      env: { ...process.env, NODE_OPTIONS: "", XSAAS_APP: "invalid-application", XSAAS_WORKSPACE_ROOT: "missing-snapshot" },
    });
    expect(result.error).toBeUndefined();
    expect(result.status).toBe(0);
    expect(JSON.parse(result.stdout)).toEqual(apiClientBuildPlan({ application, surface: "public" }));
  });
});
