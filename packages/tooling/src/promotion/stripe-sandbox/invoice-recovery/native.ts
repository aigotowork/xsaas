/** @aiPurpose Reuse native recovery at proved original provider time through the existing signed local fixture. */
import "server-only";
import { createApplicationBillingRuntime } from "@xsaas/saas-server/composition/billing/index.ts";
import type Stripe from "stripe";
import { and, eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/d1";
import { teamTable, userTable } from "@xsaas/app/db/schema.ts";
import { billingPaymentFactTable as facts, billingPurchaseTable as purchases } from "@xsaas/saas-server/modules/billing/storage/billing-schema.ts";
import { promotionEnrollmentTable as enrollments } from "@xsaas/saas-server/modules/promotion/storage/promotion-schema.ts";
import { recoverPaidPurchases } from "@xsaas/saas-server/modules/billing/commerce/index.ts";
import { ensureDueGrants } from "@xsaas/saas-server/modules/billing/fulfillment/index.ts";
import { createApplicationReferralPaymentRecovery } from "@xsaas/saas-server/composition/promotion/maintenance.ts";
import { readProviderPages, PROVIDER_PAGE_SIZE } from "@xsaas/saas-server/modules/billing/commerce/facts/provider/reads.ts";
import { assertNativeOwnership, assertProcessedRenewal, collectCheckpoint, type SandboxNativeRenewalInput } from "../subscription-renewal/native-clock";
import { assertSandboxInvoiceOwnership } from "../subscription-renewal/evidence";
import { assertSandboxRecoveryOrigin, assertSandboxRecoveryEvents } from "./evidence";
import type { SandboxRecoveryPlan } from "./plan";

const HISTORY_PASSES = 4;

/** @aiUsage Authenticated local dispatch only; no caller-supplied clock time or financial rows are accepted. */
export async function settleNativeSandboxRecovery({ input, database, stripe }: {
  input: SandboxNativeRecoveryInput; database: D1Database; stripe: Stripe;
}) {
  const { original, plan, thirdInvoiceId, stage } = input;
  const { scope } = original;
  const [account, balance] = await Promise.all([stripe.accounts.retrieve(null), stripe.balance.retrieve()]);
  check(account.id === scope.accountId && !balance.livemode && stripe.getApiField("version") === scope.apiVersion, "provider_scope");
  const [invoice, clock, customer, subscription, lines, population, eventPage] = await Promise.all([
    stripe.invoices.retrieve(thirdInvoiceId), stripe.testHelpers.testClocks.retrieve(plan.clockId),
    stripe.customers.retrieve(scope.customerId), stripe.subscriptions.retrieve(scope.subscriptionId),
    readProviderPages({ fetchPage: (cursor) => stripe.invoices.listLineItems(thirdInvoiceId, page(cursor)) }),
    readProviderPages({ fetchPage: (cursor) => stripe.invoices.list({ customer: scope.customerId, subscription: scope.subscriptionId, ...page(cursor) }) }),
    readProviderPages({ fetchPage: (cursor) => stripe.events.list({ type: stage === "paid" ? "invoice.paid"
      : plan.experiment === "decline" ? "invoice.payment_failed" : "invoice.payment_action_required",
      created: { gte: scope.runStartedAtSeconds }, ...page(cursor) }) }),
  ]);
  assertNativeThirdPopulation({ plan, thirdInvoiceId, linesComplete: lines.complete, population });
  assertSandboxInvoiceOwnership({ scope, invoice, lines: lines.data });
  check(!customer.deleted, "customer_deleted");
  assertSandboxRecoveryOrigin({ plan, customer, subscription });
  assertNativeThirdClock({ plan, clock, line: lines.data[0] });
  check(eventPage.complete, "original_event");
  const events = assertSandboxRecoveryEvents({ plan, state: stage, evidence: { invoice,
    events: eventPage.data.filter((event) => event.data.object.object === "invoice" && event.data.object.id === thirdInvoiceId),
    wallObservedAtSeconds: Math.floor(Date.now() / 1000) } });
  const checkpoint = await collectCheckpoint({ input: original, database });
  if (stage === "unsettled") {
    check(invoice.status === "open" && invoice.attempted && invoice.amount_paid === 0 && invoice.status_transitions.paid_at === null,
    "original_unsettled");
    return { checkpoint, duplicate: checkpoint, now: clock.frozen_time * 1000, kind: "provider_clock_native_failure_observation" };
  }
  check(invoice.status === "paid" && invoice.amount_paid === scope.amountMinor && invoice.amount_remaining === 0
    && Number.isSafeInteger(invoice.status_transitions.paid_at) && invoice.status_transitions.paid_at! >= invoice.created
    && invoice.status_transitions.paid_at! >= plan.boundary && clock.frozen_time > invoice.status_transitions.paid_at!, "original_paid");
  const db = drizzle(database.withSession("first-primary"));
  const [purchase, buyer, team, enrollment, paid] = await Promise.all([
    db.select().from(purchases).where(eq(purchases.id, scope.purchaseId)).get(),
    db.select().from(userTable).where(eq(userTable.id, scope.buyerUserId)).get(),
    db.select().from(teamTable).where(eq(teamTable.id, scope.buyerWorkspaceId)).get(),
    db.select().from(enrollments).where(eq(enrollments.enrollmentId, original.enrollmentId)).get(),
    db.select().from(facts).where(and(eq(facts.purchaseId, scope.purchaseId), eq(facts.accountId, scope.accountId),
      eq(facts.providerMode, "test"), eq(facts.status, "paid"))),
  ]);
  assertNativeOwnership({ input: original, provider: { invoice }, purchase, buyer, team, enrollment });
  assertProcessedRenewal({ input: { ...original, renewalInvoiceId: thirdInvoiceId }, provider: { lines: lines.data, events }, paid });
  const now = clock.frozen_time * 1000;
  const target = { workspaceId: scope.buyerWorkspaceId };
  const runtime = createApplicationBillingRuntime({ database, now });
  for (let pass = 0; pass < HISTORY_PASSES; pass++) {
    await recoverPaidPurchases({ target, runtime });
    await ensureDueGrants({ target, now, runtime });
    await createApplicationReferralPaymentRecovery({ database, now: () => now }).reconcile({ buyerId: scope.buyerUserId, now });
  }
  const recovered = await collectCheckpoint({ input: original, database });
  await recoverPaidPurchases({ target, runtime });
  await ensureDueGrants({ target, now, runtime });
  await createApplicationReferralPaymentRecovery({ database, now: () => now }).reconcile({ buyerId: scope.buyerUserId, now });
  return { checkpoint: recovered, duplicate: await collectCheckpoint({ input: original, database }), now,
    kind: "provider_clock_native_invoice_recovery" };
}

function assertNativeThirdPopulation({ plan, thirdInvoiceId, linesComplete, population }: {
  plan: SandboxRecoveryPlan; thirdInvoiceId: string; linesComplete: boolean;
  population: { complete: boolean; data: Stripe.Invoice[] };
}) {
  const { scope } = plan;
  check(linesComplete && population.complete && population.data.length === 3 && new Set(population.data.map((row) => row.id)).size === 3
    && population.data.some((row) => row.id === scope.firstInvoiceId && row.status === "paid")
    && population.data.some((row) => row.id === plan.secondInvoiceId && row.status === "paid")
    && population.data.some((row) => row.id === thirdInvoiceId)
    && thirdInvoiceId !== scope.firstInvoiceId && thirdInvoiceId !== plan.secondInvoiceId, "third_population");
}

function assertNativeThirdClock({ plan, clock, line }: {
  plan: SandboxRecoveryPlan; clock: Stripe.TestHelpers.TestClock; line: Stripe.InvoiceLineItem;
}) {
  const { scope } = plan;
  check(clock.id === plan.clockId && !clock.livemode && clock.name === "promotion:" + scope.runId + ":" + scope.purchaseId
    && clock.status === "ready" && line.period.start === plan.boundary && clock.frozen_time >= plan.boundary
    && clock.frozen_time < line.period.end, "provider_clock");
}

function page(cursor?: string) {
  return { limit: PROVIDER_PAGE_SIZE, ...(cursor ? { starting_after: cursor } : {}) };
}

function check(condition: unknown, code: string): asserts condition {
  if (!condition) {
    throw new Error("sandbox_native_invoice_recovery:" + code);
  }
}

export interface SandboxNativeRecoveryInput {
  kind: "invoice_recovery"; original: SandboxNativeRenewalInput; plan: SandboxRecoveryPlan;
  thirdInvoiceId: string; stage: "unsettled" | "paid";
}
