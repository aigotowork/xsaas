/** @aiPurpose Pin the entitlement repo's single batched payment-fact read and grouping. */
import { expect, test, vi } from "vitest";
import type { DrizzleD1Database } from "drizzle-orm/d1";
import type { PaymentFact } from "@xsaas/saas-server/modules/billing/commerce/contracts.ts";
import { createBillingEntitlementRepo } from "./entitlements";

vi.mock("server-only", () => ({}));

const TARGET = { workspaceId: "workspace-1" };

test("groups payment facts by purchase in two reads", async () => {
  const fake = createFakeDb({
    purchases: [purchaseRow({ id: "purchase-1" }), purchaseRow({ id: "purchase-2" })],
    receipts: [
      { purchaseId: "purchase-1", fact: fact("event-1") },
      { purchaseId: "purchase-2", fact: fact("event-2") },
      { purchaseId: "purchase-1", fact: fact("event-3") },
    ],
  });
  const repo = createBillingEntitlementRepo({ db: fake.db });

  const result = await repo.listPaidPurchases({ target: TARGET });

  expect(fake.reads).toEqual(["purchases", "facts"]);
  expect(result.map((row) => ({
    id: row.purchase.id,
    facts: row.facts.map((entry) => entry.eventId),
  }))).toEqual([
    { id: "purchase-1", facts: ["event-1", "event-3"] },
    { id: "purchase-2", facts: ["event-2"] },
  ]);
});

test("returns no purchases without reading facts when none are paid", async () => {
  const fake = createFakeDb({ purchases: [], receipts: [] });
  const repo = createBillingEntitlementRepo({ db: fake.db });

  await expect(repo.listPaidPurchases({ target: TARGET })).resolves.toEqual([]);
  expect(fake.reads).toEqual(["purchases"]);
});

function createFakeDb({ purchases, receipts }: {
  purchases: Array<Record<string, unknown>>;
  receipts: Array<{ purchaseId: string; fact: PaymentFact }>;
}) {
  const reads: string[] = [];
  const db = {
    select() {
      return {
        from() {
          return {
            where() {
              const rows = reads.length === 0 ? purchases : receipts;
              reads.push(reads.length === 0 ? "purchases" : "facts");
              return {
                then(resolve: (value: unknown) => unknown) {
                  return Promise.resolve(rows).then(resolve);
                },
                get() {
                  return Promise.resolve(undefined);
                },
              };
            },
          };
        },
      };
    },
  };
  return { db: db as unknown as DrizzleD1Database, reads };
}

function purchaseRow({ id }: { id: string }): Record<string, unknown> {
  return {
    id,
    workspaceId: TARGET.workspaceId,
    resourceKind: null,
    resourceId: null,
    productId: "product-1",
    productRevision: 1,
    bindingSnapshot: {
      provider: "stripe",
      accountId: "acct_1",
      mode: "test",
      productRef: { id: "product-1", revision: 1 },
      productId: "prod_1",
      priceId: "price_1",
      verifiedPrice: { amountMinor: 100, currency: "usd", interval: "month" },
    },
    discountSnapshot: null,
    quantity: 1,
    actorId: "user-1",
    requestKey: `request-${id}`,
    createdAt: 1,
    status: "paid",
    checkoutSessionId: null,
    checkoutUrl: null,
    customerId: null,
    subscriptionId: null,
    subscriptionItemId: null,
    cancelAt: null,
  };
}

function fact(eventId: string): PaymentFact {
  return {
    provider: "stripe",
    accountId: "acct_1",
    mode: "test",
    eventId,
    objectId: `object-${eventId}`,
    customerId: "cus_1",
    productId: "product-1",
    priceId: "price_1",
    coverageKey: "month",
    quantity: 1,
    status: "paid",
    coverageStart: 1,
    coverageEnd: 2,
    anchor: 1,
    occurredAt: 1,
  };
}
