import { describe, expect, test } from "vitest";
import { transform } from "esbuild";
import {
  CHECKOUT_RECOVERY_CAPABILITY_HEADER, CHECKOUT_RECOVERY_SETUP_PATH, checkoutSetupCommand,
  readCheckoutSetupEnvelope, sandboxCheckoutRecoveryOverlaySource, validateCheckoutRecoveryAuthority
} from "./authority";
import type { SandboxCheckoutRecoveryAuthority } from "./contracts";

const authority: SandboxCheckoutRecoveryAuthority = {
  runId: "checkout-one", capability: "a".repeat(64), accountId: "acct_1QS3M1LcluBJMvIO",
  mode: "test", apiVersion: "2026-08-26.dahlia", staffUserId: "staff_original",
  checkout: {
    target: { workspaceId: "workspace_original" }, productRef: { id: "product_original", revision: 1 },
    quantity: 1, actorId: "buyer_original", requestKey: "buyer_original_checkout", returnUrl: "http://127.0.0.1:19000/billing"
  }
};

function envelope(overrides: RequestInit = {}): Request {
  return new Request("http://127.0.0.1:19000" + CHECKOUT_RECOVERY_SETUP_PATH, {
    method: "POST",
    headers: { [CHECKOUT_RECOVERY_CAPABILITY_HEADER]: authority.capability },
    body: JSON.stringify({ kind: "prepare", runId: authority.runId }), ...overrides
  });
}

describe("finite generated Checkout authority", () => {
  test("accepts only the exact bounded local run and excludes capability from durable command", async () => {
    expect(await readCheckoutSetupEnvelope({ request: envelope(), authority })).toBe("prepare");
    expect(checkoutSetupCommand(authority)).not.toContain(authority.capability);
    expect(checkoutSetupCommand(authority)).not.toEqual(checkoutSetupCommand({ ...authority, checkout: { ...authority.checkout, quantity: 2 } }));
  });
  test.each<RequestInit>([
    { headers: {} }, { method: "PUT" }, { body: JSON.stringify({ kind: "prepare", runId: "other" }) },
    { body: JSON.stringify({ kind: "prepare", runId: authority.runId, actorId: "attacker" }) },
    { body: "x".repeat(1025) }, { headers: { [CHECKOUT_RECOVERY_CAPABILITY_HEADER]: authority.capability, "content-length": "1025" } },
  ])("refuses caller authority or oversize data %#", async (overrides) => {
    await expect(readCheckoutSetupEnvelope({ request: envelope(overrides), authority })).rejects.toThrow();
  });
  test("refuses a nonlocal or different loopback origin", async () => {
    for (const url of ["https://example.com", "http://127.0.0.1:19001"]) {
      const request = new Request(url + CHECKOUT_RECOVERY_SETUP_PATH, envelope());
      await expect(readCheckoutSetupEnvelope({ request, authority })).rejects.toThrow("local_request");
    }
  });
  test("rejects changed account, mode, API, target bounds and nonlocal return URL", () => {
    const variants = [{ ...authority, accountId: "acct_other" }, { ...authority, mode: "live" },
    { ...authority, apiVersion: "2026-09-30.endive" },
    { ...authority, checkout: { ...authority.checkout, quantity: 101 } },
    { ...authority, checkout: { ...authority.checkout, actorId: "" } },
    { ...authority, checkout: { ...authority.checkout, returnUrl: "https://example.com/billing" } }];
    for (const variant of variants) {
      // Exercise a generated-JS input outside the compile-time literal authority as well.
      expect(() => validateCheckoutRecoveryAuthority(JSON.parse(JSON.stringify(variant)))).toThrow();
    }
  });
  test("generates valid isolated TypeScript and preserves normal request delegation", async () => {
    const source = sandboxCheckoutRecoveryOverlaySource(authority);
    expect(source).toContain("return response ?? original.fetch(request, env, context)");
    expect(source).toContain("stripe: requireApplicationBilling().getProvider");
    expect((await transform(source, { loader: "ts" })).warnings).toEqual([]);
  });
});
