import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { expect, test } from "vitest";
import { resolveApplicationContext } from "../../application/context.mjs";
import { applicationEnvironment } from "../../application/launcher.mjs";

const TIMEOUT_MS = 20_000;

test.each(["starter", "example"])("%s uses its real setup imports and isolated GitHub destinations", (app) => {
  const context = resolveApplicationContext({ app });
  const billing = fileURLToPath(new URL("../billing.ts", import.meta.url));
  const command = fileURLToPath(new URL("../command.ts", import.meta.url));
  const settings = fileURLToPath(new URL("../ui/settings.ts", import.meta.url));
  const administrator = fileURLToPath(new URL("../admin.ts", import.meta.url));
  const configuration = fileURLToPath(new URL("../configuration.ts", import.meta.url));
  const integrations = fileURLToPath(new URL("../integrations.ts", import.meta.url));
  const release = fileURLToPath(new URL("../../operations/release-plan.mjs", import.meta.url));
  const script = `
    import assert from "node:assert/strict";
    import { pathToFileURL } from "node:url";
    globalThis.fetch = async () => { throw new Error("Unexpected provider access"); };
    const billing = await import(pathToFileURL(${JSON.stringify(billing)}));
    await import(pathToFileURL(${JSON.stringify(settings)}));
    await import(pathToFileURL(${JSON.stringify(administrator)}));
    const { runSetup } = await import(pathToFileURL(${JSON.stringify(command)}));
    assert.equal(await runSetup({ argv: ["--help"] }), 0);
    if (${JSON.stringify(context.billingCatalog)} === false) {
      const { selectSetupEnvironment } = await import(pathToFileURL(${JSON.stringify(configuration)}));
      assert.deepEqual(selectSetupEnvironment({ environment: { STRIPE_SECRET_KEY: "inherited", STRIPE_PRICE_CUSTOM: "inherited" }, destination: "worker-secret" }), {});
      assert.deepEqual(selectSetupEnvironment({ environment: { STRIPE_PRICE_CUSTOM: "inherited" }, destination: "github-variable" }), {});
      assert.deepEqual(billing.getSetupPriceKeys(), []);
      assert.equal(billing.inspectStripe({ env: { STRIPE_SECRET_KEY: "inherited" } }).enabled, false);
      assert.throws(() => billing.inspectStripe({ env: { SETUP_STRIPE: "true" } }), /billingCatalog/);
      await billing.applyStripe({ target: {}, env: {}, run: async () => { throw new Error("Unselected Stripe command"); } });
    } else {
      assert.ok(billing.getSetupPriceKeys().length > 0);
    }
    const { HELP } = await import(pathToFileURL(${JSON.stringify(fileURLToPath(new URL("../command-output.ts", import.meta.url)))}));
    assert.ok(HELP.includes("pnpm app --app " + ${JSON.stringify(app)} + " setup --check"));
    assert.ok(!HELP.includes("pnpm run setup"));
    const { applicationGithubVariablePrefix } = await import(pathToFileURL(${JSON.stringify(release)}));
    const prefix = applicationGithubVariablePrefix(${JSON.stringify({ id: context.id, appRoot: context.appRoot })});
    const { inspectIntegrations, applyIntegrations } = await import(pathToFileURL(${JSON.stringify(integrations)}));
    const target = { projectName: "fixture-product", hostname: "fixture.example.org", repository: "owner/fixture", email: "operator@example.org" };
    const env = { CLOUDFLARE_ACCOUNT_ID: "selected-account", CLOUDFLARE_ZONE_ID: "selected-zone", CLOUDFLARE_API_TOKEN: "private-fixture" };
    const writes = [];
    const run = async ({ args, input }) => {
      if (args[0] === "api") {
        return { code: 0, stdout: JSON.stringify({ full_name: target.repository }) };
      }
      if (args[1] === "list") {
        return { code: 0, stdout: "[]" };
      }
      writes.push({ args, input });
      return { code: 0, stdout: "" };
    };
    const inspection = await inspectIntegrations({ target, env, run, githubLogin: "fixture-owner" });
    await applyIntegrations({ inspection, target, env, run });
    const variables = writes.filter(({ args }) => args[0] === "variable");
    assert.ok(variables.some(({ args }) => args[2] === prefix + "CLOUDFLARE_ACCOUNT_ID"));
    assert.ok(variables.some(({ args }) => args[2] === prefix + "NEXT_PUBLIC_SITE_URL"));
    assert.ok(writes.some(({ args, input }) => args[0] === "secret" && args[2] === prefix + "CLOUDFLARE_API_TOKEN" && input === env.CLOUDFLARE_API_TOKEN));
    assert.ok(writes.every(({ args }) => args.includes(target.repository)));
    if (prefix) {
      assert.ok(writes.every(({ args }) => args[2].startsWith(prefix)));
    }
  `;
  const result = spawnSync(process.execPath, ["--conditions=react-server", "--input-type=module", "--eval", script], {
    cwd: context.repoRoot,
    env: applicationEnvironment({ context }),
    encoding: "utf8", timeout: TIMEOUT_MS,
  });
  expect(result.error).toBeUndefined();
  expect(result.stderr).toBe("");
  expect(result.status).toBe(0);
}, TIMEOUT_MS * 2);
