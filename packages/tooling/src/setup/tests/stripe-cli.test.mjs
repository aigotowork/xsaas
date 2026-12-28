import { describe, expect, test, vi } from "vitest";

import { createStripeCliClient } from "../stripe-cli.ts";

const identity = { authorized: true, mode: "test", account_id: "acct_fixture" };
const success = (body) => ({ code: 0, stdout: JSON.stringify(body), stderr: "" });

describe("authenticated Stripe CLI transport", () => {
  test("leaves credentials with the CLI and delegates public catalog fields in a pinned test context", async () => {
    const run = vi.fn(async ({ args }) => success(args[0] === "whoami" ? identity : { id: "prod_fixture", object: "product", livemode: false }));
    const env = { STRIPE_API_KEY: "sk_live_notForCli", STRIPE_SECRET_KEY: "sk_test_notForCli" };
    const client = await createStripeCliClient({ run, env });
    const product = await client.stripe.products.create({ name: "Public plan", metadata: { template_project: "fork" } });
    expect(client.accountId).toBe(identity.account_id);
    expect(product.id).toBe("prod_fixture");
    const call = run.mock.calls[1][0];
    expect(call.command).toBe("stripe");
    expect(call.args.slice(0, 2)).toEqual(["post", "/v1/products"]);
    expect(call.args).toContain("--confirm");
    expect(call.args.join(" ")).toContain("--stripe-context acct_fixture");
    expect(call.args).toContain("Stripe-Livemode: false");
    expect(call.args).toContain("name=Public plan");
    expect(call.args).toContain("metadata[template_project]=fork");
    expect(JSON.stringify(call.args)).not.toContain("sk_");
    expect(call.input).toBeUndefined();
    expect(call.env.STRIPE_API_KEY).toBeUndefined();
    expect(call.env.STRIPE_SECRET_KEY).toBeUndefined();
  });

  test.each([
    { ...identity, mode: "live" },
    { ...identity, authorized: false },
    { ...identity, account_id: "bad-account" },
    {},
  ])("does not provision with an unverified test session", async (account) => {
    const run = vi.fn(async () => success(account));
    expect(await createStripeCliClient({ run, env: {} })).toBeNull();
    expect(run).toHaveBeenCalledTimes(1);
  });

  test.each(["missing", "invalid-json", "throws"])("handles %s CLI authentication privately", async (failure) => {
    const run = vi.fn(async () => {
      if (failure === "throws") {
        throw new Error("private-auth-diagnostic");
      }
      return { code: failure === "missing" ? 127 : 0, stdout: "private-auth-diagnostic", stderr: "" };
    });
    expect(await createStripeCliClient({ run, env: {} })).toBeNull();
  });

  test("uses SDK pagination without duplicating resource iteration", async () => {
    const run = vi.fn(async ({ args }) => {
      if (args[0] === "whoami") {
        return success(identity);
      }
      const secondPage = args.includes("starting_after=prod_first");
      return success({ object: "list", data: [{ id: secondPage ? "prod_last" : "prod_first", livemode: false }], has_more: !secondPage });
    });
    const client = await createStripeCliClient({ run, env: {} });
    const products = await client.stripe.products.list({ limit: 1 }).autoPagingToArray({ limit: 2 });
    expect(products.map((product) => product.id)).toEqual(["prod_first", "prod_last"]);
    expect(run).toHaveBeenCalledTimes(3);
  });

  test.each(["live-resource", "live-page", "account-change", "error", "invalid-json", "nonzero", "throws"])(
    "rejects %s provider output without disclosure", async (failure) => {
      const run = vi.fn(async ({ args }) => {
        if (args[0] === "whoami") {
          return success(identity);
        }
        if (failure === "throws") {
          throw new Error("private-provider-output");
        }
        if (failure === "nonzero" || failure === "invalid-json") {
          return { code: failure === "nonzero" ? 1 : 0, stdout: "private-provider-output", stderr: "private-provider-output" };
        }
        const responses = {
          "live-resource": { object: "product", livemode: true },
          "live-page": { object: "list", data: [{ livemode: true }], has_more: false },
          "account-change": { object: "account", id: "acct_changed" },
          error: { error: { message: "private-provider-output" } },
        };
        return success(responses[failure]);
      });
      const client = await createStripeCliClient({ run, env: {} });
      await expect(client.stripe.accounts.retrieve()).rejects.not.toThrow("private-provider-output");
      expect(run).toHaveBeenCalledTimes(2);
    },
  );

  test.each(["unsupported-path", "private-value", "unsupported-field"])("refuses %s before it reaches command arguments", async (failure) => {
    const run = vi.fn(async () => success(identity));
    const client = await createStripeCliClient({ run, env: {} });
    const request = failure === "unsupported-path" ? client.stripe.customers.list()
      : client.stripe.products.create(failure === "private-value" ? { name: "sk_test_private" } : { description: "unsupported" });
    await expect(request).rejects.toThrow();
    expect(run).toHaveBeenCalledTimes(1);
  });
});
