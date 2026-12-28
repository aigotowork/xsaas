import { describe, expect, test } from "vitest";
import { parseEventEvidence, STRIPE_SANDBOX_API_VERSION, verifyProviderPrice } from "./manifest.mjs";

describe("isolated synthetic Sandbox evidence contracts", () => {
  test.each(["one_time", "subscription"])("retains a linked native %s first payment without implying renewal", (kind) => {
    const evidence = createEvidence({ kind });
    expect(parseEventEvidence({ value: evidence })).toEqual(evidence);
    expect(evidence.subscription).toBeNull();
  });

  test("preserves observed half-minor rounding disagreement for independent inspection", () => {
    const evidence = createEvidence();
    evidence.paymentObservation.quoteComparison = {
      expectedDiscountMinor: 62,
      actualDiscountMinor: 63,
      deltaMinor: 1,
      matches: false,
    };
    expect(parseEventEvidence({ value: evidence }).paymentObservation.quoteComparison).toEqual({
      expectedDiscountMinor: 62,
      actualDiscountMinor: 63,
      deltaMinor: 1,
      matches: false,
    });
    evidence.paymentObservation.quoteComparison.deltaMinor = 0;
    expect(() => parseEventEvidence({ value: evidence })).toThrow("quote_comparison_invalid");
  });

  test.each(["sourceIds", "fulfillmentIds", "grantIds"])("does not claim paid entitlement evidence without %s", (key) => {
    const evidence = createEvidence();
    evidence.localEvidence[key] = [];
    expect(() => parseEventEvidence({ value: evidence })).toThrow("paid_evidence_incomplete");
  });

  test("rejects a local payment fact that belongs to a different original event", () => {
    const evidence = createEvidence();
    evidence.localEvidence.paymentFactEventIds = ["evt_SyntheticUnrelated"];
    expect(() => parseEventEvidence({ value: evidence })).toThrow("payment_fact_event_mismatch");
  });

  test("retains failed forwarding as evidence instead of turning it into successful delivery", () => {
    const evidence = createEvidence();
    evidence.delivery = { eventId: "evt_SyntheticPayment", received: false, forwardStatuses: [500] };
    expect(parseEventEvidence({ value: evidence }).delivery).toEqual(evidence.delivery);
  });

  test("a first invoice cannot also prove renewal", () => {
    const evidence = createEvidence({ kind: "subscription" });
    evidence.subscription = {
      testClockId: "clock_Synthetic",
      customerId: "cus_Synthetic",
      subscriptionId: "sub_Synthetic",
      firstInvoiceId: "in_SyntheticFirst",
      renewalInvoiceId: "in_SyntheticFirst",
      product: evidence.product,
    };
    expect(() => parseEventEvidence({ value: evidence })).toThrow("subscription_invoice_identity_mismatch");
  });

  test.each(["foreign_account", "live_price", "inactive_price", "unsupported_cadence"])("refuses provider %s before accepting its binding", async (scenario) => {
    const provider = createProvider();
    if (scenario === "foreign_account") {
      provider.account.id = "acct_OtherSynthetic";
    }
    if (scenario === "live_price") {
      provider.price.livemode = true;
    }
    if (scenario === "inactive_price") {
      provider.price.active = false;
    }
    if (scenario === "unsupported_cadence") {
      provider.price.recurring = { interval: "month", interval_count: 2 };
    }
    await expect(verifyProviderPrice({
      stripe: provider.stripe,
      expectedAccountId: "acct_Synthetic",
      priceId: "price_Synthetic",
    })).rejects.toThrow("provider_scope_or_price_invalid");
  });

  test("normalizes only independently read active test Price terms", async () => {
    const provider = createProvider();
    await expect(verifyProviderPrice({
      stripe: provider.stripe,
      expectedAccountId: "acct_Synthetic",
      priceId: "price_Synthetic",
      expected: { amountMinor: 500, currency: "usd", interval: null },
    })).resolves.toEqual({
      accountId: "acct_Synthetic",
      mode: "test",
      productId: "prod_Synthetic",
      priceId: "price_Synthetic",
      amountMinor: 500,
      currency: "usd",
      interval: null,
    });
  });
});

function createEvidence({ kind = "one_time" } = {}) {
  const amounts = { currency: "usd", grossMinor: 500, discountMinor: 63, taxMinor: 0, totalMinor: 437, cashPaidMinor: 437 };
  return {
    schemaVersion: 1,
    runId: "synthetic-fixture",
    accountId: "acct_Synthetic",
    mode: "test",
    apiVersion: STRIPE_SANDBOX_API_VERSION,
    product: {
      id: "synthetic-product",
      revision: 1,
      kind,
      productId: "prod_Synthetic",
      priceId: "price_Synthetic",
      amountMinor: 500,
      currency: "usd",
      interval: kind === "subscription" ? "month" : null,
    },
    purchaseId: "synthetic-purchase",
    checkoutSessionId: "cs_test_Synthetic",
    paymentEvidence: "paid",
    originalEventIds: ["evt_SyntheticPayment"],
    delivery: { eventId: "evt_SyntheticPayment", received: true, forwardStatuses: [200] },
    localEvidence: {
      paymentFactEventIds: ["evt_SyntheticPayment"],
      sourceIds: ["synthetic-source"],
      fulfillmentIds: ["synthetic-fulfillment"],
      grantIds: ["synthetic-grant"],
      rewardIds: [],
      refundEventIds: [],
      reversalIds: [],
    },
    paymentObservation: {
      eventId: "evt_SyntheticPayment",
      paymentId: "synthetic-payment",
      paymentIntentId: "pi_Synthetic",
      invoiceId: kind === "subscription" ? "in_SyntheticFirst" : null,
      subscriptionId: kind === "subscription" ? "sub_Synthetic" : null,
      providerPaymentStatus: "paid",
      providerActual: { ...amounts },
      nativeActual: { ...amounts },
      quoteComparison: { expectedDiscountMinor: 63, actualDiscountMinor: 63, deltaMinor: 0, matches: true },
    },
    subscription: null,
  };
}

function createProvider() {
  const account = { id: "acct_Synthetic" };
  const product = { id: "prod_Synthetic", livemode: false, active: true };
  const price = { id: "price_Synthetic", product: product.id, active: true, livemode: false, unit_amount: 500, currency: "usd", recurring: null };
  return {
    account,
    price,
    stripe: {
      accounts: { retrieve: async () => account },
      balance: { retrieve: async () => ({ livemode: false }) },
      prices: { retrieve: async () => price },
      products: { retrieve: async () => product },
    },
  };
}
