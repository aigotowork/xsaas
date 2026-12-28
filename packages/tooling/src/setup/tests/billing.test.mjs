import { afterEach, describe, expect, test, vi } from "vitest";
import { fileURLToPath } from "node:url";

import { applyStripe, inspectStripe } from "../billing.ts";
import { getSetupDefinition } from "../configuration.ts";
import { SETUP_COMMAND } from "../config.ts";
import { stripeSetupEnvKeys } from "../../commands/stripe-setup.mjs";

const target = { projectName: "fork-app", hostname: "billing.example.com", repository: "owner/fork", email: "owner@example.com" };
const keys = { STRIPE_SECRET_KEY: "rk_test_fixture", NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY: "pk_test_fixture" };
const generated = "STRIPE_PRICE_CUSTOM=price_monthly\nSTRIPE_PRICE_CUSTOM_YEAR=price_yearly\nSTRIPE_PORTAL_CONFIG_ID=bpc_portal\n";

afterEach(() => {
  vi.restoreAllMocks();
});

describe("Stripe setup inspection", () => {
  test("leaves an unconfigured optional integration disabled", async () => {
    expect(inspectStripe({ env: { STRIPE_SECRET_KEY: "", UNRELATED: "value" } })).toMatchObject({ enabled: false, manualActions: [] });
    const run = vi.fn();
    expect(await applyStripe({ target, env: {}, run })).toMatchObject({ env: {}, wrangler: [], manualActions: [] });
    expect(run).not.toHaveBeenCalled();
  });

  test("reports durable keys as manual prerequisites when Stripe is explicitly selected", () => {
    const result = inspectStripe({ env: { SETUP_STRIPE: "true" } });
    expect(result.enabled).toBe(false);
    expect(result.manualActions.join(" ")).toContain("STRIPE_SECRET_KEY");
    expect(result.manualActions.join(" ")).toContain("NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY");
  });

  test("explicitly disabling Stripe overrides existing settings without consulting the CLI", async () => {
    const env = { ...keys, SETUP_STRIPE: "false", STRIPE_WEBHOOK_SECRET: "whsec_existing" };
    const run = vi.fn();
    expect(inspectStripe({ env })).toMatchObject({ enabled: false, manualActions: [] });
    expect(await applyStripe({ target, env, run })).toMatchObject({ env: {}, wrangler: [], manualActions: [] });
    expect(run).not.toHaveBeenCalled();
  });

  test.each(["STRIPE_PRICE_CUSTOM", "STRIPE_PORTAL_CONFIG_ID", "STRIPE_WEBHOOK_SECRET", "NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY"])(
    "recognizes billing intent from %s", (field) => {
      const result = inspectStripe({ env: { [field]: "configured" } });
      expect(result.enabled).toBe(false);
      expect(result.manualActions.join(" ")).toContain("STRIPE_SECRET_KEY");
      expect(result.manualActions.join(" ")).toContain("https://dashboard.stripe.com/test/apikeys");
      expect(result.manualActions.join(" ")).toContain("mode 600");
    },
  );

  test.each(["sk_live_fixture", "rk_live_fixture", "oak_fixture", "malformed", "sk_test_bad\nINJECTED=value"])(
    "refuses unsupported secret key kinds without disclosing %s", async (secret) => {
      const run = vi.fn();
      const env = { ...keys, STRIPE_SECRET_KEY: secret };
      const result = await applyStripe({ target, env, run });
      expect(result.manualActions.join(" ")).toContain("test-mode application keys only");
      expect(JSON.stringify(result)).not.toContain(secret);
      expect(run).not.toHaveBeenCalled();
    },
  );

  test.each(["sk_test_fixture", "rk_test_fixture"])("accepts %s only with a test publishable key", (secret) => {
    expect(inspectStripe({ env: { ...keys, STRIPE_SECRET_KEY: secret } }).enabled).toBe(true);
    expect(inspectStripe({ env: { ...keys, STRIPE_SECRET_KEY: secret, NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY: "pk_live_fixture" } }).enabled).toBe(false);
  });

  test("reports missing catalog/signing configuration without disabling provisioning", () => {
    const result = inspectStripe({ env: keys });
    expect(result.enabled).toBe(true);
    for (const name of stripeSetupEnvKeys()) {
      expect(result.manualActions.join(" ")).toContain(name);
    }
    const configured = Object.fromEntries(stripeSetupEnvKeys().map((key) => [key, "configured"]));
    expect(inspectStripe({ env: { ...keys, ...configured } }).manualActions).toEqual([]);
  });

  test("explains the missing publishable key's purpose, source, build destination and next command", () => {
    const result = inspectStripe({ env: { STRIPE_SECRET_KEY: keys.STRIPE_SECRET_KEY } });
    const action = result.manualActions.find((item) => item.startsWith("NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY:"));
    expect(action).toContain(getSetupDefinition("NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY").description);
    expect(action).toContain('copy "Publishable key" (starts with pk_test_)');
    expect(action).toContain("https://dashboard.stripe.com/test/apikeys");
    expect(action).toContain("NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY= in");
    expect(action).toContain("github-variable");
    expect(action).toContain("build");
    expect(action).toContain(`Then run ${SETUP_COMMAND}`);
    expect(action).not.toContain(keys.STRIPE_SECRET_KEY);
  });

  test("reads only native selection metadata when the provider/catalog module is imported", async () => {
    vi.resetModules();
    vi.doMock("node:fs", async (importOriginal) => {
      const native = await importOriginal();
      return {
        ...native,
        readFileSync(file, options) {
          if (!String(file).endsWith("/package.json")) {
            throw new Error("Environment, deployment and runtime workspace files are unavailable");
          }
          return native.readFileSync(file, options);
        },
      };
    });
    try {
      const { inspectStripe: inspect } = await import("../billing.ts");
      expect(inspect({ env: {} }).enabled).toBe(false);
    } finally {
      vi.doUnmock("node:fs");
      vi.resetModules();
    }
  });
});

describe("Stripe setup apply", () => {
  test("captures assignments privately and returns only resource IDs as Wrangler patches", async () => {
    const signingSecret = "whsec_fixture";
    const run = vi.fn(async () => ({ code: 0, stdout: `private diagnostics\n${generated}STRIPE_WEBHOOK_SECRET=${signingSecret}\n`, stderr: "private stderr" }));
    const result = await applyStripe({ target, env: keys, run });

    expect(run).toHaveBeenCalledWith({
      command: process.execPath,
      args: [fileURLToPath(new URL("../../commands/stripe-setup.mjs", import.meta.url)), "--no-write", "--with-webhook", `https://${target.hostname}/api/stripe/webhook`],
      env: { ...keys, SETUP_PROJECT: target.projectName },
    });
    expect(result.env).toEqual({ ...keys, STRIPE_WEBHOOK_SECRET: signingSecret, STRIPE_PRICE_CUSTOM: "price_monthly", STRIPE_PRICE_CUSTOM_YEAR: "price_yearly", STRIPE_PORTAL_CONFIG_ID: "bpc_portal" });
    expect(result.wrangler).toHaveLength(3);
    expect(result.wrangler).toEqual(expect.arrayContaining([
      { path: ["vars", "STRIPE_PRICE_CUSTOM"], value: "price_monthly" },
      { path: ["vars", "STRIPE_PRICE_CUSTOM_YEAR"], value: "price_yearly" },
      { path: ["vars", "STRIPE_PORTAL_CONFIG_ID"], value: "bpc_portal" },
    ]));
    expect(JSON.stringify([result.messages, result.manualActions, result.wrangler])).not.toContain(signingSecret);
    expect(result.manualActions).toEqual([]);
  });

  test("retains the existing signing secret when Stripe cannot reveal it again", async () => {
    const env = { ...keys, STRIPE_WEBHOOK_SECRET: "whsec_existing" };
    const run = vi.fn(async () => ({ code: 0, stdout: generated, stderr: "" }));
    const result = await applyStripe({ target, env, run });
    expect(result.env.STRIPE_WEBHOOK_SECRET).toBe(env.STRIPE_WEBHOOK_SECRET);
    expect(result.manualActions).toEqual([]);
  });

  test("can provision with a durable test secret while the publishable key remains missing", async () => {
    const run = vi.fn(async () => ({ code: 0, stdout: `${generated}STRIPE_WEBHOOK_SECRET=whsec_created\n`, stderr: "" }));
    const env = { STRIPE_SECRET_KEY: keys.STRIPE_SECRET_KEY };
    const result = await applyStripe({ target, env, run });
    expect(result.manualActions.join(" ")).toContain("NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY");
    expect(result.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY).toBeUndefined();
    expect(result.env.STRIPE_SECRET_KEY).toBe(keys.STRIPE_SECRET_KEY);
    expect(result.messages.join(" ")).toContain("Billing is not ready");
    expect(run.mock.calls[0][0].command).toBe(process.execPath);
  });

  test("provides a manual recovery action for an existing endpoint with a missing secret", async () => {
    const run = vi.fn(async () => ({ code: 0, stdout: generated, stderr: "" }));
    const result = await applyStripe({ target, env: keys, run });
    expect(result.manualActions.join(" ")).toContain("STRIPE_WEBHOOK_SECRET");
    expect(result.env.STRIPE_WEBHOOK_SECRET).toBeUndefined();
  });

  test.each(["exit", "throw"])("withholds child secrets on %s failure", async (failure) => {
    const secret = "whsec_notForLogs";
    const run = vi.fn(async () => {
      if (failure === "throw") {
        throw new Error(secret);
      }
      return { code: 1, stdout: secret, stderr: secret };
    });
    await expect(applyStripe({ target, env: keys, run })).rejects.toThrow("Stripe setup failed");
    await expect(applyStripe({ target, env: keys, run })).rejects.not.toThrow(secret);
  });

  test.each(["", "STRIPE_PORTAL_CONFIG_ID=bpc_portal\n", `${generated}STRIPE_WEBHOOK_SECRET=not-a-secret\n`, `${generated}STRIPE_PRICE_CUSTOM=sk_test_notAnId\n`])(
    "rejects incomplete or invalid assignments without disclosing output", async (stdout) => {
      const run = vi.fn(async () => ({ code: 0, stdout, stderr: "" }));
      await expect(applyStripe({ target, env: keys, run })).rejects.toThrow("no child output was disclosed");
    },
  );
});

describe("Stripe CLI provisioning fallback", () => {
  function authenticatedRun({ reuseEndpoint = false, identity = { authorized: true, mode: "test", account_id: "acct_fixture" } } = {}) {
    let created = 0;
    const run = vi.fn(async ({ args }) => {
      if (args[0] === "whoami") {
        return { code: 0, stdout: JSON.stringify(identity), stderr: "" };
      }
      const [method, path] = args;
      let body;
      if (path === "/v1/account") {
        body = { id: identity.account_id, object: "account" };
      } else if (method === "get" && path === "/v1/webhook_endpoints" && reuseEndpoint) {
        body = { object: "list", data: [{ id: "we_existing", url: `https://${target.hostname}/api/stripe/webhook`, livemode: false }], has_more: false };
      } else if (method === "get") {
        body = { object: "list", data: [], has_more: false };
      } else {
        const prefix = { prices: "price", products: "prod", webhook_endpoints: "we", billing_portal: "bpc" }[path.split("/")[2]];
        const id = `${prefix}_${++created}`;
        body = { id, livemode: false, active: true };
        if (prefix === "we" && !reuseEndpoint) {
          body.secret = "whsec_created";
        }
      }
      return { code: 0, stdout: JSON.stringify(body), stderr: "private-diagnostic" };
    });
    return run;
  }

  test("prepares the full existing catalog through the CLI while leaving runtime keys missing", async () => {
    const log = vi.spyOn(console, "log").mockImplementation(() => undefined);
    const error = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const run = authenticatedRun();
    const env = { STRIPE_WEBHOOK_SECRET: "whsec_existing" };
    const result = await applyStripe({ target, env, run });

    for (const key of stripeSetupEnvKeys()) {
      expect(result.env[key]).toBeTruthy();
    }
    expect(result.env.STRIPE_SECRET_KEY).toBeUndefined();
    expect(result.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY).toBeUndefined();
    expect(result.env.STRIPE_WEBHOOK_SECRET).toBe("whsec_created");
    expect(result.manualActions.join(" ")).toContain("STRIPE_SECRET_KEY");
    expect(result.manualActions.join(" ")).toContain("NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY");
    expect(result.messages.join(" ")).toContain("Billing is not ready");
    expect(inspectStripe({ env: result.env }).enabled).toBe(false);
    const publicOutput = JSON.stringify([result.messages, result.manualActions, result.wrangler]);
    expect(publicOutput).not.toContain("whsec_");
    expect(publicOutput).not.toContain("private-diagnostic");
    expect(JSON.stringify(run.mock.calls.map(([input]) => input.args))).not.toContain("whsec_");
    expect(run.mock.calls.every(([input]) => input.command === "stripe" && !input.args.includes("--live"))).toBe(true);
    expect(run.mock.calls.some(([input]) => input.args.includes(`url=https://${target.hostname}/api/stripe/webhook`))).toBe(true);
    expect(run.mock.calls.some(([input]) => input.args.includes(`metadata[template_project]=${target.projectName}`))).toBe(true);
    expect(log).not.toHaveBeenCalled();
    expect(error).not.toHaveBeenCalled();
  });

  test("can prepare a fresh project through CLI-only authentication when explicitly selected", async () => {
    const run = authenticatedRun();
    const result = await applyStripe({ target, env: { SETUP_STRIPE: "true" }, run });
    expect(run.mock.calls[0][0].args[0]).toBe("whoami");
    for (const key of stripeSetupEnvKeys()) {
      expect(result.env[key]).toBeTruthy();
    }
    expect(result.manualActions.join(" ")).toContain("STRIPE_SECRET_KEY");
    expect(result.manualActions.join(" ")).toContain("NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY");
    expect(inspectStripe({ env: result.env }).enabled).toBe(false);
  });

  test("retains a local signing secret when the CLI reuses an existing endpoint", async () => {
    const run = authenticatedRun({ reuseEndpoint: true });
    const env = { STRIPE_WEBHOOK_SECRET: "whsec_existing" };
    const result = await applyStripe({ target, env, run });
    expect(result.env.STRIPE_WEBHOOK_SECRET).toBe(env.STRIPE_WEBHOOK_SECRET);
    expect(run.mock.calls.some(([input]) => input.args[0] === "post" && input.args[1] === "/v1/webhook_endpoints/we_existing")).toBe(true);
  });

  test.each(["unavailable", "live", "unauthorized"])("keeps billing unready for %s CLI authentication without mutation", async (state) => {
    const run = state === "unavailable" ? vi.fn(async () => ({ code: 127, stdout: "private", stderr: "private" }))
      : authenticatedRun({ identity: { authorized: state !== "unauthorized", mode: state === "live" ? "live" : "test", account_id: "acct_fixture" } });
    const result = await applyStripe({ target, env: { STRIPE_PRICE_CUSTOM: "price_existing" }, run });
    expect(result.env).toEqual({});
    expect(result.wrangler).toEqual([]);
    expect(result.manualActions.join(" ")).toContain("Stripe CLI test authentication is unavailable");
    expect(run).toHaveBeenCalledTimes(1);
  });
});
