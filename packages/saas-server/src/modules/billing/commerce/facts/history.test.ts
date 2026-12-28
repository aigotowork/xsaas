import { createTestBillingRuntime } from "@xsaas/app/tests/fixtures/billing-runtime.ts";
/** @aiPurpose Fake-provider coverage of history checkpoint ordering and completeness boundaries. */
import { beforeEach, describe, expect, test, vi } from "vitest";
import Stripe from "stripe";
import { stripeInvoice } from "@xsaas/app/tests/fixtures/stripe-money.ts";
import { syncBuyerHistory } from "./history";

const scan = vi.hoisted(() => ({ history: { buyerId: "buyer_fixture", provider: "stripe", accountId: "acct_fixture", providerMode: "test",
  scanId: "scan_fixture",
  customerIds: ["cus_fixture"], customerIndex: 0, stage: "invoices", cursor: null as string | null, startedAt: 100_000,
  completeThrough: null as number | null, reviewReason: null as string | null, updatedAt: 100_000 },
  team: { id: "workspace_fixture", stripeCustomerId: "cus_fixture" } as { id: string; stripeCustomerId: string | null } | null,
  purchases: [] as { customerId: string | null }[], historyPresent: true, saveHistory: true,
  mutations: [] as string[], recordInvoice: vi.fn(), recordCheckout: vi.fn(), invoices: vi.fn(), sessions: vi.fn() }));

vi.mock("server-only", () => ({}));
vi.mock("@xsaas/app/config/server.ts", () => ({ getServerConfig: () => ({ billing: { scopeValid: true, accountId: "acct_fixture", mode: "test" } }) }));
vi.mock("@xsaas/saas-server/modules/billing/stripe.ts", () => ({ getStripe: vi.fn() }));
vi.mock("./stripe-reader", () => ({ recordStripeInvoice: scan.recordInvoice, recordStripeCheckout: scan.recordCheckout }));
function runtime() {
  return createTestBillingRuntime({ now: 200_000, repo: { providerFacts: {
    readHistory: async () => scan.historyPresent ? { ...scan.history, scope: { provider: "stripe", accountId: "acct_fixture", mode: "test" } } as import("../../model/index").PaymentHistoryState : null,
    findOwnerTeam: async () => scan.team ? { ...scan.team, personalOwnerId: "buyer_fixture" } : null,
    listBuyerCustomers: async () => scan.purchases,
    initializeHistory: async ({ history }) => {
      scan.mutations.push("initialize");
      if (scan.saveHistory) {
        Object.assign(scan.history, history);
        scan.historyPresent = true;
      }
    },
    checkpointHistory: async ({ checkpoint }) => {
      scan.mutations.push("checkpoint");
      Object.assign(scan.history, checkpoint);
    },
  } } });
}

beforeEach(() => {
  Object.assign(scan.history, { stage: "invoices", customerIds: ["cus_fixture"], cursor: null, customerIndex: 0, completeThrough: null, reviewReason: null });
  scan.history.startedAt = 100_000;
  scan.team = { id: "workspace_fixture", stripeCustomerId: "cus_fixture" };
  scan.purchases = [];
  scan.historyPresent = true;
  scan.saveHistory = true;
  scan.mutations.length = 0;
  scan.recordInvoice.mockReset().mockImplementation(async () => { scan.mutations.push("invoice"); return true; });
  scan.recordCheckout.mockReset().mockImplementation(async () => { scan.mutations.push("checkout"); return true; });
  scan.invoices.mockReset().mockResolvedValue({ data: [], has_more: false });
  scan.sessions.mockReset().mockResolvedValue({ data: [], has_more: false });
});

describe("durable buyer history scan", () => {
  test("a fresh scan fences before the current provider second and saves before listing", async () => {
    scan.historyPresent = false;
    expect(await syncBuyerHistory({ buyerId: "buyer_fixture", stripe: stripe(), scope: { provider: "stripe", accountId: "acct_fixture", mode: "test" } , runtime: runtime()})).toMatchObject({ status: "scanning", completeThrough: null });
    expect(scan.history.startedAt).toBe(199_000);
    expect(scan.invoices).toHaveBeenCalledWith(expect.objectContaining({ customer: "cus_fixture", created: { lte: 199 } }));
    expect(scan.mutations).toEqual(["initialize", "checkpoint"]);
  });

  test.each([19, 20, 21])("%s retained customer identities respect the exact scan cap", async (count) => {
    scan.historyPresent = false;
    scan.team = { id: "workspace_fixture", stripeCustomerId: null };
    scan.purchases = Array.from({ length: count }, (_, index) => ({ customerId: "cus_" + index }));
    expect(await syncBuyerHistory({ buyerId: "buyer_fixture", stripe: stripe(), scope: { provider: "stripe", accountId: "acct_fixture", mode: "test" } , runtime: runtime()})).toMatchObject({
      status: count <= 20 ? "scanning" : "review", completeThrough: null, reviewReason: count <= 20 ? null : "customer_history_limit" });
    expect(scan.invoices).toHaveBeenCalledTimes(count <= 20 ? 1 : 0);
  });

  test("missing personal workspace stays review without initializing or listing history", async () => {
    scan.historyPresent = false;
    scan.team = null;
    expect(await syncBuyerHistory({ buyerId: "buyer_fixture", stripe: stripe(), scope: { provider: "stripe", accountId: "acct_fixture", mode: "test" } , runtime: runtime()})).toEqual({
      status: "review", completeThrough: null, reviewReason: "personal_workspace_missing" });
    expect(scan.invoices).not.toHaveBeenCalled();
    expect(scan.mutations).toEqual([]);
  });

  test("missing receipt after initialization throws rather than certifying review or completeness", async () => {
    scan.historyPresent = false;
    scan.saveHistory = false;
    await expect(syncBuyerHistory({ buyerId: "buyer_fixture", stripe: stripe(), scope: { provider: "stripe", accountId: "acct_fixture", mode: "test" } , runtime: runtime()})).rejects.toThrow("payment_history_receipt_missing");
    expect(scan.invoices).not.toHaveBeenCalled();
    expect(scan.mutations).toEqual(["initialize"]);
  });

  test("persists monetary receipts before advancing a bounded page cursor", async () => {
    scan.invoices.mockResolvedValue({ data: [{ id: "in_fixture", status: "paid" }], has_more: true });
    expect(await syncBuyerHistory({ buyerId: "buyer_fixture", stripe: stripe(), scope: { provider: "stripe", accountId: "acct_fixture", mode: "test" } , runtime: runtime()})).toEqual({ status: "scanning", completeThrough: null, reviewReason: null });
    expect(scan.mutations).toEqual(["invoice", "checkpoint"]);
    expect(scan.history.cursor).toBe("in_fixture");
    expect(scan.invoices.mock.calls[0][0]).toMatchObject({ customer: "cus_fixture", created: { lte: 100 }, limit: 5 });
  });

  test("failed receipt persistence cannot advance the history fence", async () => {
    scan.invoices.mockResolvedValue({ data: [{ id: "in_fixture", status: "paid" }], has_more: false });
    scan.recordInvoice.mockRejectedValue(new Error("persistence_unavailable"));
    await expect(syncBuyerHistory({ buyerId: "buyer_fixture", stripe: stripe(), scope: { provider: "stripe", accountId: "acct_fixture", mode: "test" } , runtime: runtime()})).rejects.toThrow("persistence_unavailable");
    expect(scan.mutations).toEqual([]);
    expect(scan.history).toMatchObject({ stage: "invoices", cursor: null, completeThrough: null });
  });

  test("completeness appears only after both provider collections are exhausted", async () => {
    expect((await syncBuyerHistory({ buyerId: "buyer_fixture", stripe: stripe(), scope: { provider: "stripe", accountId: "acct_fixture", mode: "test" } , runtime: runtime()})).status).toBe("scanning");
    expect(scan.history).toMatchObject({ stage: "sessions", completeThrough: null });
    expect(await syncBuyerHistory({ buyerId: "buyer_fixture", stripe: stripe(), scope: { provider: "stripe", accountId: "acct_fixture", mode: "test" } , runtime: runtime()})).toEqual({ status: "complete", completeThrough: 100_000, reviewReason: null });
    expect(scan.history).toMatchObject({ stage: "complete", completeThrough: 100_000 });
  });

  test("unowned historical paid checkout cannot establish first-payment completeness", async () => {
    scan.history.stage = "sessions";
    scan.sessions.mockResolvedValue({ data: [{ id: "cs_unknown", mode: "payment", invoice: null, payment_status: "paid" }], has_more: false });
    scan.recordCheckout.mockResolvedValue(false);
    expect(await syncBuyerHistory({ buyerId: "buyer_fixture", stripe: stripe(), scope: { provider: "stripe", accountId: "acct_fixture", mode: "test" } , runtime: runtime()})).toEqual({ status: "review", completeThrough: null,
      reviewReason: "historical_checkout_ownership_unknown" });
  });

  test("a stalled provider continuation cannot certify completion", async () => {
    scan.invoices.mockResolvedValue({ data: [], has_more: true });
    await expect(syncBuyerHistory({ buyerId: "buyer_fixture", stripe: stripe(), scope: { provider: "stripe", accountId: "acct_fixture", mode: "test" } , runtime: runtime()})).rejects.toThrow("payment_history_cursor_stalled");
    expect(scan.mutations).toEqual([]);
  });

  test.each(["complete", "review"])("a terminal %s receipt replays without another provider page", async (stage) => {
    Object.assign(scan.history, { stage, completeThrough: stage === "complete" ? 100_000 : null,
      reviewReason: stage === "review" ? "historical_invoice_ownership_unknown" : null });
    expect(await syncBuyerHistory({ buyerId: "buyer_fixture", stripe: stripe(), scope: { provider: "stripe", accountId: "acct_fixture", mode: "test" } , runtime: runtime()})).toMatchObject({ status: stage,
      completeThrough: scan.history.completeThrough, reviewReason: scan.history.reviewReason });
    expect(scan.invoices).not.toHaveBeenCalled();
    expect(scan.sessions).not.toHaveBeenCalled();
    expect(scan.mutations).toEqual([]);
  });

  test.each(["paid", "open"])("unowned %s invoices preserve the paid-ownership guard", async (status) => {
    scan.invoices.mockResolvedValue({ data: [{ id: "in_unowned", status }], has_more: false });
    scan.recordInvoice.mockResolvedValue(false);
    expect(await syncBuyerHistory({ buyerId: "buyer_fixture", stripe: stripe(), scope: { provider: "stripe", accountId: "acct_fixture", mode: "test" } , runtime: runtime()})).toMatchObject({
      status: status === "paid" ? "review" : "scanning", completeThrough: null,
      reviewReason: status === "paid" ? "historical_invoice_ownership_unknown" : null });
  });

  test("exhausting one customer starts the next customer before certifying completeness", async () => {
    Object.assign(scan.history, { stage: "sessions", customerIds: ["cus_fixture", "cus_earlier"] });
    expect(await syncBuyerHistory({ buyerId: "buyer_fixture", stripe: stripe(), scope: { provider: "stripe", accountId: "acct_fixture", mode: "test" } , runtime: runtime()})).toMatchObject({ status: "scanning", completeThrough: null });
    expect(scan.history).toMatchObject({ customerIndex: 1, stage: "invoices", cursor: null });
    await syncBuyerHistory({ buyerId: "buyer_fixture", stripe: stripe(), scope: { provider: "stripe", accountId: "acct_fixture", mode: "test" } , runtime: runtime()});
    expect(scan.invoices).toHaveBeenCalledWith(expect.objectContaining({ customer: "cus_earlier", created: { lte: 100 } }));
    expect(await syncBuyerHistory({ buyerId: "buyer_fixture", stripe: stripe(), scope: { provider: "stripe", accountId: "acct_fixture", mode: "test" } , runtime: runtime()})).toMatchObject({ status: "complete", completeThrough: 100_000 });
  });

  test("a repeated nonempty cursor cannot checkpoint or rewind the history fence", async () => {
    scan.history.cursor = "in_previous";
    scan.invoices.mockResolvedValue({ data: [{ id: "in_previous", status: "paid" }], has_more: true });
    await expect(syncBuyerHistory({ buyerId: "buyer_fixture", stripe: stripe(), scope: { provider: "stripe", accountId: "acct_fixture", mode: "test" } , runtime: runtime()})).rejects.toThrow("payment_history_cursor_stalled");
    expect(scan.mutations).toEqual(["invoice"]);
    expect(scan.history).toMatchObject({ cursor: "in_previous", stage: "invoices", completeThrough: null });
  });
});

function stripe(): Stripe {
  const client = new Stripe("sk_test_fixture");
  Object.assign(client, { accounts: { retrieve: async () => ({ id: "acct_fixture" }) }, invoices: { list: scan.invoices,
    retrieve: async (id: string) => stripeInvoice({ id }) }, checkout: { sessions: { list: scan.sessions } } });
  return client;
}
