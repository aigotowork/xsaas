/** @aiPurpose Prove original financial identities gate cleanup writes and repeated finalization is inert. */
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { attemptProviderCleanup } from "./run-cleanup.mjs";

const directories = [];
beforeEach(() => {
  vi.stubEnv("PROMOTION_STRIPE_SANDBOX_LIMITS", "0");
});
afterEach(async () => {
  vi.unstubAllEnvs();
  for (const path of directories.splice(0)) {
    await rm(path, { recursive: true, force: true });
  }
});

test("only the original scoped subscription is canceled, once across repeated finalization", async () => {
  const input = await fixture();
  await attemptProviderCleanup(input);
  await attemptProviderCleanup(input);
  expect(input.stripe.subscriptions.cancel).toHaveBeenCalledExactlyOnceWith("sub_original");
  expect(input.state.error).toBeNull();
  expect(JSON.parse(await readFile(input.path, "utf8"))).toMatchObject({
    runId: input.runId, accountId: input.accountId, checkoutSessionId: "cs_test_Original",
    subscriptionId: "sub_original", action: "cancel_same_run_session_subscription", completed: true,
  });
});

test.each(["receipt_account", "purchase_identity", "subscription_customer"])("%s mismatch preserves provider state and records incomplete cleanup", async (mismatch) => {
  const input = await fixture();
  if (mismatch === "receipt_account") {
    const path = `${input.browserReceiptPath}.progress.json`;
    const receipt = JSON.parse(await readFile(path, "utf8"));
    await writeFile(path, JSON.stringify({ ...receipt, accountId: "acct_other" }));
  } else if (mismatch === "purchase_identity") {
    input.session.client_reference_id = "other-purchase";
  } else {
    input.subscription.customer = "cus_other";
  }
  await attemptProviderCleanup(input);
  expect(input.stripe.subscriptions.cancel).not.toHaveBeenCalled();
  expect(input.state.error).toMatchObject({ code: "provider_cleanup_incomplete" });
  expect(JSON.parse(await readFile(input.path, "utf8"))).toMatchObject({ completed: false });
});

async function fixture() {
  const directory = await mkdtemp(join(tmpdir(), "sandbox-cleanup-unit-"));
  directories.push(directory);
  const browserReceiptPath = join(directory, "browser.json");
  const runId = "run_original";
  const accountId = "acct_original";
  const priceId = "price_original";
  const session = { id: "cs_test_Original", livemode: false, mode: "subscription", status: "complete",
    payment_status: "paid", client_reference_id: "purchase_original", customer: "cus_original", subscription: "sub_original" };
  const subscription = { id: "sub_original", livemode: false, customer: "cus_original", status: "active",
    items: { data: [{ price: { id: priceId }, quantity: 1 }] } };
  const stripe = {
    checkout: { sessions: {
      retrieve: vi.fn(async () => session),
      listLineItems: vi.fn(async () => ({ data: [{ price: { id: priceId }, quantity: 1 }] })),
    } },
    subscriptions: { retrieve: vi.fn(async () => subscription),
      cancel: vi.fn(async (id) => ({ id, livemode: false, status: "canceled" })) },
  };
  await writeFile(`${browserReceiptPath}.progress.json`, JSON.stringify({ runId, accountId, mode: "test",
    product: { kind: "subscription", priceId }, purchase: { checkoutSessionId: session.id, purchaseId: session.client_reference_id } }));
  return { stripe, browserReceiptPath, runId, accountId, priceId, kind: "subscription", session, subscription,
    path: join(directory, "cleanup.json"), state: { attempted: false, error: null } };
}
