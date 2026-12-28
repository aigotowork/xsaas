import { createTestBillingLedger } from "@xsaas/app/tests/fixtures/billing-ledger.ts";
import { createTestBillingContext, createTestBillingRuntime } from "@xsaas/app/tests/fixtures/billing-runtime.ts";
/** @aiPurpose Exercise real D1 exception populations, ordered audit and idempotent review receipts without settlement side effects. */
/** @aiPurpose Exercise real D1 exception populations, ordered audit and idempotent review receipts without settlement side effects. */
import { env } from "cloudflare:workers";
import { and, eq } from "drizzle-orm";
import { expect, test } from "vitest";
import { billingEventTable, billingFulfillmentTable, billingOperationTable, billingPaymentFactTable } from "@xsaas/saas-server/modules/billing/storage/billing-schema.ts";
import { billingReviewTable } from "@xsaas/saas-server/modules/billing/storage/billing-review-schema.ts";
import { teamMembershipTable, teamTable, userTable } from "@xsaas/app/db/schema.ts";
import { SYSTEM_ROLES_ENUM } from "@xsaas/saas-server/modules/teams/policy/team-roles.ts";
import { createCatalogRegistry } from "@xsaas/saas-server/modules/billing/catalog/registry.ts";
import type { CatalogDocument } from "@xsaas/saas-server/modules/billing/catalog/contracts.ts";
import type { CommerceRuntime } from "@xsaas/saas-server/modules/billing/commerce/runtime.ts";
import type { CheckoutProvider, PaymentFact, PaymentBinding } from "@xsaas/saas-server/modules/billing/commerce/contracts.ts";
import { startCheckout } from "@xsaas/saas-server/modules/billing/commerce/service.ts";
import { processPaymentFact } from "@xsaas/saas-server/modules/billing/commerce/payments.ts";
import { grantPackage } from "@xsaas/saas-server/modules/billing/fulfillment/service.ts";

import { queryBillingExceptions } from "@xsaas/saas-server/modules/billing/queries/exceptions/service.ts";
import { queryBillingAudit } from "@xsaas/saas-server/modules/billing/queries/audit.ts";
import { queryBillingReviews, recordBillingReview } from "@xsaas/saas-server/modules/billing/queries/reviews/service.ts";
import type { BillingExceptionQuery } from "@xsaas/saas-server/modules/billing/queries/exceptions/contracts.ts";
import type { BillingReviewCommand } from "@xsaas/saas-server/modules/billing/queries/reviews/contracts.ts";
import { BILLING_EXCEPTION_POLICY } from "@xsaas/saas-server/modules/billing/queries/exceptions/selector.ts";

const NOW = Date.UTC(2026, 10, 1);
const BEFORE = NOW - 2 * 60 * 60_000;
const WINDOW = { from: BEFORE - 1, until: NOW + 1 };
const WALLET = { id: "workbench-credit", revision: 1 };
const PACKAGE = { id: "workbench-package", revision: 1 };
const PRODUCT = { id: "workbench-product", revision: 1 };

test("exception reads isolate exact targets, page filtered roots and exclude normal future effects", async () => {
  const fixture = await createFixture();
  const { db } = createTestBillingContext(createTestBillingRuntime(fixture.runtime));
  const original = await db
    .select()
    .from(billingFulfillmentTable)
    .where(eq(billingFulfillmentTable.id, fixture.fulfillmentId))
    .get();
  if (!original) {
    throw new Error("fixture_fulfillment_missing");
  }
  const { id: __id, ...copy } = original;
  await db
    .update(billingFulfillmentTable)
    .set({ status: "blocked", code: "rule_missing" })
    .where(eq(billingFulfillmentTable.id, original.id));
  const [second] = await db
    .insert(billingFulfillmentTable)
    .values({ ...copy, effectKey: crypto.randomUUID(), status: "blocked" })
    .returning();
  const [resource] = await db
    .insert(billingFulfillmentTable)
    .values({
      ...copy,
      scopeKey: JSON.stringify([
        fixture.target.workspaceId,
        "project",
        "resource",
      ]),
      resourceKind: "project",
      resourceId: "resource",
      effectKey: crypto.randomUUID(),
      status: "blocked",
    })
    .returning();
  await db.insert(billingFulfillmentTable).values({
    ...copy,
    effectKey: crypto.randomUUID(),
    status: "scheduled",
    dueAt: NOW + 60_000,
  });
  const input: BillingExceptionQuery = {
    category: "fulfillment_blocked",
    observedAt: NOW,
    scope: { kind: "target", target: fixture.target },
    time: WINDOW,
    page: { limit: 1 },
  };
  const first = await queryBillingExceptions({
    input,
    runtime: createTestBillingRuntime(fixture.runtime),
  });
  expect(first.items).toHaveLength(1);
  expect(first.nextCursor).not.toBeNull();
  const next = await queryBillingExceptions({
    input: { ...input, page: { limit: 1, cursor: first.nextCursor! } },
    runtime: createTestBillingRuntime(fixture.runtime),
  });
  expect(
    new Set([...first.items, ...next.items].map((item) => item.subject.id)),
  ).toEqual(new Set([original.id, second.id]));
  const all = await queryBillingExceptions({
    input: {
      ...input,
      page: undefined,
      scope: {
        kind: "workspace",
        workspaceId: fixture.target.workspaceId,
        includeResources: true,
      },
    },
    runtime: createTestBillingRuntime(fixture.runtime),
  });
  expect(all.items.map((item) => item.subject.id)).toContain(resource.id);
  expect(
    (
      await queryBillingExceptions({
        input: { ...input, category: "fulfillment_overdue" },
        runtime: createTestBillingRuntime(fixture.runtime),
      })
    ).items,
  ).toHaveLength(0);
  await expect(
    queryBillingExceptions({
      input: {
        ...input,
        category: "fulfillment_retry_wait",
        page: { cursor: first.nextCursor! },
      },
      runtime: createTestBillingRuntime(fixture.runtime),
    }),
  ).rejects.toThrow("invalid_billing_cursor");
  expect(
    (await fixture.ledger.listGrants({ target: fixture.target })).items,
  ).toHaveLength(1);
});

test("processed reversal review and delayed unprocessed paid receipts remain independent", async () => {
  const fixture = await createFixture();
  const { db } = createTestBillingContext(createTestBillingRuntime(fixture.runtime));
  const original = fixture.runtime.registry;
  fixture.runtime.registry = {
    ...original,
    getPackage() {
      throw new Error("catalog_temporarily_missing");
    },
  };
  const result = await processPaymentFact({
    fact: fixture.fact,
    runtime: createTestBillingRuntime(fixture.runtime),
  });
  expect(result.status).toBe("blocked");
  fixture.runtime.registry = original;
  fixture.runtime.now = NOW;
  const delayed = await queryBillingExceptions({
    input: {
      category: "payment_delayed",
      scope: { kind: "target", target: fixture.target },
      observedAt: NOW,
      time: WINDOW,
    },
    runtime: createTestBillingRuntime(fixture.runtime),
  });
  expect(delayed.items.map((item) => item.sourceId)).toEqual([
    fixture.purchaseId,
  ]);
  const reversal = {
    ...fixture.fact,
    eventId: "partial-refund",
    objectId: "refund-object",
    status: "refunded" as const,
    reversal: { amountMinor: 1, totalMinor: 100, requiresReview: true },
  };
  await processPaymentFact({ fact: reversal, runtime: createTestBillingRuntime(fixture.runtime) });
  const payment = await db
    .select()
    .from(billingPaymentFactTable)
    .where(
      and(
        eq(billingPaymentFactTable.purchaseId, fixture.purchaseId),
        eq(billingPaymentFactTable.status, "refunded"),
      ),
    )
    .get();
  expect(payment?.processedAt).toBe(NOW);
  const review = await queryBillingExceptions({
    input: {
      category: "payment_review",
      observedAt: NOW,
      scope: { kind: "target", target: fixture.target },
      time: WINDOW,
    },
    runtime: createTestBillingRuntime(fixture.runtime),
  });
  expect(review.items.map((item) => item.subject.id)).toEqual([payment!.id]);
  const before = await db
    .select()
    .from(billingPaymentFactTable)
    .where(eq(billingPaymentFactTable.id, payment!.id))
    .get();
  await recordBillingReview({
    input: {
      subject: { kind: "payment", id: payment!.id },
      requestKey: "payment-review",
      reason: "partial reversal",
      decision: "checked",
      result: "Recorded; cash settlement remains with provider",
    },
    actorId: "staff",
    runtime: createTestBillingRuntime(fixture.runtime),
  });
  expect(
    await db
      .select()
      .from(billingPaymentFactTable)
      .where(eq(billingPaymentFactTable.id, payment!.id))
      .get(),
  ).toEqual(before);
  expect(
    (
      await queryBillingExceptions({
        input: {
          category: "payment_review",
          observedAt: NOW,
          scope: { kind: "target", target: fixture.target },
          time: WINDOW,
        },
        runtime: createTestBillingRuntime(fixture.runtime),
      })
    ).items,
  ).toHaveLength(1);
});

test("review replay is durable, conflicts are refused, and usage holds survive a checked review", async () => {
  const fixture = await createFixture();
  const operation = await reserveFixture(fixture);
  fixture.runtime.now = NOW;
  const { db } = createTestBillingContext(createTestBillingRuntime(fixture.runtime));
  const before = await fixture.ledger.getBalanceSummary({
    target: fixture.target,
  });
  const input: BillingReviewCommand = {
    subject: { kind: "operation", id: operation.operationId },
    requestKey: "review-operation",
    reason: "executor result unknown",
    decision: "checked",
    result: "No durable completion proof; retain hold",
  };
  const [first, replay] = await Promise.all([
    recordBillingReview({ input, actorId: "staff", runtime: createTestBillingRuntime(fixture.runtime) }),
    recordBillingReview({ input, actorId: "staff", runtime: createTestBillingRuntime(fixture.runtime) }),
  ]);
  expect(replay).toEqual(first);
  expect(
    await db
      .select()
      .from(billingReviewTable)
      .where(eq(billingReviewTable.id, first.id)),
  ).toHaveLength(1);
  await expect(
    recordBillingReview({
      input: { ...input, result: "different decision" },
      actorId: "staff",
      runtime: createTestBillingRuntime(fixture.runtime),
    }),
  ).rejects.toMatchObject({ code: "billing_request_conflict" });
  const event = await db
    .select()
    .from(billingEventTable)
    .where(eq(billingEventTable.operationId, operation.operationId))
    .get();
  const linked = await recordBillingReview({
    input: {
      ...input,
      requestKey: "linked-review",
      linkedAction: { kind: "billing_event", id: event!.eventId },
    },
    actorId: "staff",
    runtime: createTestBillingRuntime(fixture.runtime),
  });
  expect(linked.linkedAction?.id).toBe(event!.eventId);
  await expect(
    recordBillingReview({
      input: {
        ...input,
        requestKey: "wrong-action",
        linkedAction: { kind: "fulfillment_attempt", id: "other" },
      },
      actorId: "staff",
      runtime: createTestBillingRuntime(fixture.runtime),
    }),
  ).rejects.toMatchObject({ code: "billing_review_action_mismatch" });
  expect(
    await fixture.ledger.getBalanceSummary({ target: fixture.target }),
  ).toEqual(before);
  expect(
    (
      await fixture.ledger.getOperation({
        target: fixture.target,
        operationId: operation.operationId,
      })
    )?.state,
  ).toBe("reserved");
  expect(
    (
      await queryBillingReviews({
        input: {
          scope: { kind: "target", target: fixture.target },
          subject: input.subject,
          time: WINDOW,
        },
        runtime: createTestBillingRuntime(fixture.runtime),
      })
    ).items,
  ).toHaveLength(2);
  const stale = await queryBillingExceptions({
    input: {
      category: "usage_stale",
      observedAt: NOW,
      scope: { kind: "target", target: fixture.target },
      time: WINDOW,
    },
    runtime: createTestBillingRuntime(fixture.runtime),
  });
  expect(stale.items.map((item) => item.subject.id)).toEqual([
    operation.operationId,
  ]);
  await db
    .update(billingOperationTable)
    .set({ state: "reconciliation_required", updatedAt: NOW })
    .where(eq(billingOperationTable.operationId, operation.operationId));
  const reconciliation = await queryBillingExceptions({
    input: {
      category: "usage_reconciliation",
      observedAt: NOW,
      scope: { kind: "target", target: fixture.target },
      time: WINDOW,
    },
    runtime: createTestBillingRuntime(fixture.runtime),
  });
  expect(reconciliation.items.map((item) => item.subject.id)).toEqual([
    operation.operationId,
  ]);
});

test("audit filters the declared full population and orders sequence despite out-of-order occurred times", async () => {
  const fixture = await createFixture();
  await reserveFixture(fixture);
  const { db } = createTestBillingContext(createTestBillingRuntime(fixture.runtime));
  const rows = await db
    .select()
    .from(billingEventTable)
    .where(eq(billingEventTable.workspaceId, fixture.target.workspaceId));
  for (const [index, row] of rows.entries()) {
    await db
      .update(billingEventTable)
      .set({ occurredAt: NOW - index * 1000 })
      .where(eq(billingEventTable.eventId, row.eventId));
  }
  const input = {
    scope: { kind: "target" as const, target: fixture.target },
    time: WINDOW,
    timeField: "recorded" as const,
    actorId: fixture.actorId,
    action: "usage.reserved",
    page: { limit: 1 },
  };
  const page = await queryBillingAudit({ input, runtime: createTestBillingRuntime(fixture.runtime) });
  expect(page.items).toHaveLength(1);
  expect(page.items[0]).toMatchObject({
    actorId: fixture.actorId,
    type: "usage.reserved",
  });
  const all = await queryBillingAudit({
    input: { ...input, actorId: undefined, action: undefined, page: undefined },
    runtime: createTestBillingRuntime(fixture.runtime),
  });
  const sequences = all.items.map((item) => item.sequence);
  expect(sequences).toEqual([...sequences].sort((a, b) => b - a));
  expect(
    all.items.every(
      (item) => item.createdAt >= WINDOW.from && item.createdAt < WINDOW.until,
    ),
  ).toBe(true);
});

test("global exception and both audit clock queries use indexed populations", async () => {
  const fixture = await createFixture();
  const session = env.D1_DB.withSession("first-primary");
  const queries = [
    {
      name: "fulfillment",
      query:
        'SELECT id FROM billing_fulfillment WHERE status = ? AND "dueAt" <= ? AND "createdAt" >= ? AND "createdAt" < ? ORDER BY "createdAt" DESC, id DESC LIMIT 26',
      values: ["blocked", NOW, WINDOW.from, WINDOW.until],
      index: "billing_fulfillment_status_due",
    },
    {
      name: "payment",
      query:
        'SELECT id FROM billing_payment_fact WHERE status = ? AND "processedAt" IS NULL AND "createdAt" >= ? AND "createdAt" < ? ORDER BY "createdAt" DESC, id DESC LIMIT 26',
      values: [
        "paid",
        WINDOW.from,
        NOW - BILLING_EXCEPTION_POLICY.paymentDelayMs,
      ],
      index: "billing_payment_status_created",
    },
    {
      name: "usage",
      query:
        'SELECT "operationId" FROM billing_operation WHERE state = ? AND "updatedAt" <= ? AND "createdAt" >= ? AND "createdAt" < ? ORDER BY "createdAt" DESC, "operationId" DESC LIMIT 26',
      values: ["reserved", BEFORE, WINDOW.from, WINDOW.until],
      index: "billing_operation_state_updated",
    },
    {
      name: "recorded audit",
      query:
        'SELECT sequence FROM billing_event WHERE "createdAt" >= ? AND "createdAt" < ? ORDER BY sequence DESC LIMIT 26',
      values: [WINDOW.from, WINDOW.until],
      index: "billing_event_created",
    },
    {
      name: "occurred audit",
      query:
        'SELECT sequence FROM billing_event WHERE "occurredAt" >= ? AND "occurredAt" < ? ORDER BY sequence DESC LIMIT 26',
      values: [WINDOW.from, WINDOW.until],
      index: "billing_event_occurred",
    },
  ];
  for (const query of queries) {
    const result = await session
      .prepare(`EXPLAIN QUERY PLAN ${query.query}`)
      .bind(...query.values)
      .all<{ detail: string }>();
    const detail = result.results.map((row) => row.detail).join("\n");
    expect({ population: query.name, detail }).toMatchObject({
      detail: expect.stringContaining(query.index),
    });
    expect(detail).not.toMatch(
      /SCAN billing_(fulfillment|payment_fact|operation|event)/,
    );
  }
  expect(fixture.fulfillmentId.length).toBeGreaterThan(0);
});

function document(): CatalogDocument {
  return {
    schemaVersion: 1,
    entitlements: [],
    wallets: [
      {
        ...WALLET,
        kind: "credit_wallet",
        name: "Test credits",
        scope: { kind: "workspace" },
        unit: { id: "credit", maximum: 1000 },
        consumption: "earliest_expiry_first",
      },
    ],
    packages: [
      {
        ...PACKAGE,
        name: "Test package",
        kind: "package",
        effects: [
          {
            id: "test-effect",
            kind: "credit_grant",
            wallet: WALLET,
            amount: 100,
            eligibility: "paid_coverage",
            schedule: { kind: "payment_once" },
            expiry: { kind: "never" },
          },
        ],
      },
    ],
    products: [
      {
        ...PRODUCT,
        name: "Test product",
        kind: "one_time",
        price: { amountMinor: 100, currency: "usd" },
        maximumQuantity: 1,
        packages: [PACKAGE],
        meters: [],
      },
    ],
    meters: [],
    sales: [{ id: "test-sale", product: PRODUCT }],
  };
}

async function createFixture() {
  const registry = createCatalogRegistry(document());
  const { db } = createTestBillingContext(createTestBillingRuntime({ database: env.D1_DB, registry, now: BEFORE }));
  const [user] = await db.insert(userTable).values({
    email: `billing-workbench-${crypto.randomUUID()}@example.invalid`,
    emailVerified: true, emailVerifiedAt: new Date(BEFORE), bannedAt: null, createdAt: new Date(BEFORE),
  }).returning();
  const [team] = await db.insert(teamTable).values({
    name: "Billing workbench fixture", slug: crypto.randomUUID(),
    personalOwnerId: user.id, createdAt: new Date(BEFORE),
  }).returning();
  await db.insert(teamMembershipTable).values({
    teamId: team.id, userId: user.id, roleId: SYSTEM_ROLES_ENUM.OWNER,
    isSystemRole: 1, isActive: 1, joinedAt: new Date(BEFORE),
  });
  const target = { workspaceId: team.id };
  const scope = {
    provider: "stripe" as const,
    accountId: `acct_${target.workspaceId}`,
    mode: "test" as const,
  };
  const binding: PaymentBinding = {
    ...scope,
    productRef: PRODUCT,
    productId: "prod_test",
    priceId: "price_test",
    verifiedPrice: registry.getProduct(PRODUCT).price,
  };
  const provider: CheckoutProvider = {
    scope,
    async createCheckout({ purchase }) {
      return {
        sessionId: `cs_${purchase.id}`,
        url: "https://checkout.example/test",
        customerId: "cus_test",
        subscriptionId: null,
        subscriptionItemId: null,
      };
    },
  };
  const runtime: CommerceRuntime = createTestBillingRuntime({
    database: env.D1_DB,
    now: BEFORE,
    registry,
    bindings: [binding],
    provider,
  });
  const checkout = await startCheckout({
    target,
    productRef: PRODUCT,
    quantity: 1,
    actorId: user.id,
    requestKey: "checkout",
    returnUrl: "https://app.example/billing",
    runtime: createTestBillingRuntime(runtime),
  });
  const fact: PaymentFact = {
    ...scope,
    eventId: "paid",
    objectId: "line",
    checkoutSessionId: checkout.purchase.checkoutSessionId!,
    customerId: "cus_test",
    productId: binding.productId,
    priceId: binding.priceId,
    coverageKey: "coverage",
    quantity: 1,
    status: "paid",
    coverageStart: BEFORE,
    coverageEnd: null,
    anchor: BEFORE,
    occurredAt: BEFORE,
  };
  const manual = await grantPackage({
    target,
    packageRef: PACKAGE,
    startsAt: BEFORE,
    expiresAt: null,
    actorId: "staff",
    reason: "fixture",
    requestKey: "grant",
    runtime: createTestBillingRuntime(runtime),
  });
  return {
    target,
    actorId: user.id,
    runtime,
    fact,
    purchaseId: checkout.purchase.id,
    fulfillmentId: manual.fulfillments[0].id,
    ledger: createTestBillingLedger({
      database: env.D1_DB,
      now: () => runtime.now,
    }),
  };
}

async function reserveFixture(
  fixture: Awaited<ReturnType<typeof createFixture>>,
) {
  const result = await fixture.ledger.reserve({
    target: fixture.target,
    actor: { kind: "user", id: fixture.actorId },
    requestKey: "reserve",
    reason: "trusted execution",
    correlationId: "durable-execution",
    businessOperation: "test-operation",
    meter: { id: "test-meter", revision: 1 },
    upperBound: 10,
    charges: [
      { kind: "credit", definition: WALLET, unit: "credit", amount: 10 },
    ],
  });
  if (!result.ok) {
    throw new Error(result.code);
  }
  return result.value;
}
