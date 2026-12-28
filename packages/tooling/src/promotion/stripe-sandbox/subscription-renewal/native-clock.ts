/** @aiPurpose Execute only original native services for a signed run-owned renewal at verified provider time. */
import "server-only";
import { createApplicationBillingRuntime } from "@xsaas/saas-server/composition/billing/index.ts";
import type Stripe from "stripe";
import { and, eq, inArray } from "drizzle-orm";
import { drizzle } from "drizzle-orm/d1";
import { teamTable, userTable } from "@xsaas/app/db/schema.ts";
import { billingPaymentFactTable as facts, billingPurchaseTable as purchases } from "@xsaas/saas-server/modules/billing/storage/billing-schema.ts";
import { promotionEnrollmentTable as enrollments, promotionReferralPaymentTable as receipts,
  promotionRewardTable as rewards } from "@xsaas/saas-server/modules/promotion/storage/promotion-schema.ts";
import { recoverPaidPurchases } from "@xsaas/saas-server/modules/billing/commerce/index.ts";
import { ensureDueGrants } from "@xsaas/saas-server/modules/billing/fulfillment/index.ts";
import { createApplicationReferralPaymentRecovery } from "@xsaas/saas-server/composition/promotion/maintenance.ts";
import { createApplicationPromotionRewards } from "@xsaas/saas-server/composition/promotion/billing.ts";
import { canonical } from "@xsaas/saas-server/modules/billing/ledger/index.ts";
import { readSandboxSubscriptionRenewal, type SandboxClockCommand } from "./provider";
import { sandboxInvoiceIdentity, type SandboxSubscriptionScope, type SandboxRenewalProviderEvidence } from "./evidence";
import { assertSandboxNativeRenewal } from "./evidence";
import { collectReferralSandboxEvidence, type ReferralSandboxEvidence } from "../referral-payments/evidence";

const HISTORY_PASSES = 4;
const MAX_REWARDS = 2;

/** @aiUsage Only the generated local overlay calls this after authenticating the exact private command envelope. */
export async function settleNativeSandboxRenewal({ input, database, stripe }: {
  input: SandboxNativeRenewalInput; database: D1Database; stripe: Stripe;
}) {
  const { scope, advance, renewalInvoiceId, enrollmentId } = input;
  check(canonical(advance.scope) === canonical(scope), "advance_scope");
  const provider = await readSandboxSubscriptionRenewal({ stripe, scope, advance });
  check(provider.invoice.id === renewalInvoiceId, "renewal_invoice");
  const now = provider.clock.frozen_time * 1000;
  check(Number.isSafeInteger(now), "clock_time");
  const db = drizzle(database.withSession("first-primary"));
  const [purchase, buyer, team, enrollment, paid] = await Promise.all([
    db.select().from(purchases).where(eq(purchases.id, scope.purchaseId)).get(),
    db.select().from(userTable).where(eq(userTable.id, scope.buyerUserId)).get(),
    db.select().from(teamTable).where(eq(teamTable.id, scope.buyerWorkspaceId)).get(),
    db.select().from(enrollments).where(eq(enrollments.enrollmentId, enrollmentId)).get(),
    db.select().from(facts).where(and(eq(facts.purchaseId, scope.purchaseId), eq(facts.accountId, scope.accountId),
      eq(facts.providerMode, "test"), eq(facts.status, "paid"))),
  ]);
  assertNativeOwnership({ input, provider, purchase, buyer, team, enrollment });
  assertProcessedRenewal({ input, provider, paid });
  const target = { workspaceId: scope.buyerWorkspaceId };
  const runtime = createApplicationBillingRuntime({ database, now });
  await recoverPaidPurchases({ target, runtime });
  await ensureDueGrants({ target, now, runtime });
  for (let pass = 0; pass < HISTORY_PASSES; pass++) {
    await createApplicationReferralPaymentRecovery({ database, now: () => now }).reconcile({ buyerId: scope.buyerUserId, now });
  }
  const rows = await db.select().from(receipts).where(eq(receipts.enrollmentId, enrollmentId));
  const identities = [scope.firstInvoiceId, renewalInvoiceId].map((invoiceId) => sandboxInvoiceIdentity({ scope, invoiceId }));
  check(rows.length === 2 && rows.every((row) => identities.includes(row.canonicalPaymentId)
    && row.receipt.enrollment.campaignId === input.campaignId && row.receipt.enrollment.campaignRevision === input.campaignRevision
    && row.receipt.enrollment.ruleKey === input.ruleKey && row.receipt.enrollment.rule.firstPayments === 2
    && row.receipt.enrollment.rule.paymentWindowSeconds === 90 * 86_400 && row.receipt.enrollment.rule.waitingSeconds === 120
    && row.receipt.decision.status === "eligible" && row.receipt.rewardId), "complete_referral_history_required");
  const ids = rows.map((row) => row.receipt.rewardId!);
  check(new Set(ids).size === MAX_REWARDS, "original_rewards");
  const ownedRewards = await db.select().from(rewards).where(inArray(rewards.rewardId, ids));
  check(ownedRewards.length === MAX_REWARDS && ownedRewards.every((row) => row.workspaceId === input.referrerWorkspaceId
    && row.targetUserId === input.referrerUserId && row.campaignId === input.campaignId
    && row.campaignRevision === input.campaignRevision && row.ruleKey === input.ruleKey
    && row.sourceKind === "payment" && identities.includes(row.sourceId)), "reward_scope");
  const service = createApplicationPromotionRewards({ database, now: () => now });
  for (const rewardId of ids) {
    const reward = await service.fulfill({ rewardId });
    check(reward?.status === "succeeded", "reward_not_fulfilled");
  }
  const checkpoint = await collectCheckpoint({ input, database });
  assertSandboxNativeRenewal({ scope, provider, evidence: checkpoint });
  await recoverPaidPurchases({ target, runtime });
  await ensureDueGrants({ target, now, runtime });
  await createApplicationReferralPaymentRecovery({ database, now: () => now }).reconcile({ buyerId: scope.buyerUserId, now });
  for (const rewardId of ids) {
    await service.fulfill({ rewardId });
  }
  const duplicate = await collectCheckpoint({ input, database });
  assertSandboxNativeRenewal({ scope, provider, evidence: duplicate, prior: checkpoint });
  return { kind: "provider_clock_native_service" as const, runId: scope.runId, clockId: provider.clock.id,
    now, invoiceId: renewalInvoiceId, rewardIds: ids, checkpoint, duplicate };
}

export function assertNativeOwnership({ input, provider, purchase, buyer, team, enrollment }: {
  input: SandboxNativeRenewalInput; provider: Pick<SandboxRenewalProviderEvidence, "invoice">;
  purchase: typeof purchases.$inferSelect | undefined; buyer: typeof userTable.$inferSelect | undefined;
  team: typeof teamTable.$inferSelect | undefined; enrollment: typeof enrollments.$inferSelect | undefined;
}) {
  const { scope } = input;
  check(purchase && buyer && team && enrollment && buyer.emailVerified && !buyer.bannedAt
    && team.personalOwnerId === buyer.id && team.stripeCustomerId === scope.customerId
    && buyer.createdAt.getTime() >= scope.runStartedAtSeconds * 1000, "native_origin");
  assertNativePurchase({ scope, purchase, buyer, team });
  assertFrozenEnrollment({ input, provider, enrollment });
  return buyer;
}

function assertNativePurchase({ scope, purchase, buyer, team }: {
  scope: SandboxSubscriptionScope; purchase: typeof purchases.$inferSelect;
  buyer: typeof userTable.$inferSelect; team: typeof teamTable.$inferSelect;
}) {
  check(purchase.actorId === buyer.id && purchase.workspaceId === team.id && purchase.resourceKind === null
    && purchase.resourceId === null && purchase.customerId === scope.customerId && purchase.subscriptionId === scope.subscriptionId
    && purchase.subscriptionItemId === scope.subscriptionItemId && purchase.checkoutSessionId === scope.checkoutSessionId
    && purchase.provider === "stripe" && purchase.accountId === scope.accountId && purchase.providerMode === "test"
    && purchase.productId === scope.productRef.id && purchase.productRevision === scope.productRef.revision
    && purchase.bindingSnapshot.productId === scope.productId && purchase.bindingSnapshot.priceId === scope.priceId, "native_origin");
}

function assertFrozenEnrollment({ input, provider, enrollment }: {
  input: SandboxNativeRenewalInput; provider: Pick<SandboxRenewalProviderEvidence, "invoice">; enrollment: typeof enrollments.$inferSelect;
}) {
  const { scope } = input;
  check(enrollment.userId === scope.buyerUserId && enrollment.sourceKind === "payment" && enrollment.rejectionCode === null
    && enrollment.campaignId === input.campaignId && enrollment.campaignRevision === input.campaignRevision
    && enrollment.ruleKey === input.ruleKey && enrollment.targetUserId === input.referrerUserId
    && enrollment.workspaceId === input.referrerWorkspaceId, "frozen_enrollment");
  check(enrollment.paymentsUntil !== null && provider.invoice.status_transitions.paid_at! * 1000 < enrollment.paymentsUntil
    && provider.invoice.status_transitions.paid_at! * 1000 >= enrollment.startsAt, "original_payment_deadline");
}

export function assertProcessedRenewal({ input, provider, paid }: {
  input: SandboxNativeRenewalInput; provider: Pick<SandboxRenewalProviderEvidence, "lines" | "events">; paid: (typeof facts.$inferSelect)[];
}) {
  const { scope, renewalInvoiceId } = input;
  const renewalFact = paid.filter((row) => row.fact.invoiceId === renewalInvoiceId);
  check(renewalFact.length > 0 && renewalFact.every((row) => row.processedAt !== null
    && row.fact.subscriptionId === scope.subscriptionId && row.fact.customerId === scope.customerId
    && row.fact.subscriptionItemId === scope.subscriptionItemId && row.fact.productId === scope.productId
    && row.fact.priceId === scope.priceId && row.fact.checkoutSessionId === scope.checkoutSessionId
    && row.fact.coverageStart === provider.lines[0].period.start * 1000
    && row.fact.coverageEnd === provider.lines[0].period.end * 1000
    && provider.events.some((event) => event.id === row.eventId)
    && row.fact.coverageKey === JSON.stringify([renewalInvoiceId, provider.lines[0].id])), "processed_original_renewal");
}

export async function collectCheckpoint({ input, database }: { input: SandboxNativeRenewalInput; database: D1Database }): Promise<ReferralSandboxEvidence> {
  const { scope } = input;
  const session = database.withSession("first-primary");
  const first = await session.prepare('SELECT "eventId" FROM commerce_payment_snapshot WHERE "paymentId"=? AND "accountId"=? AND "providerMode"=? ORDER BY "observedAt" LIMIT 1')
    .bind(sandboxInvoiceIdentity({ scope, invoiceId: scope.firstInvoiceId }), scope.accountId, "test").first<{ eventId: string }>();
  check(first, "original_paid_snapshot");
  return collectReferralSandboxEvidence({ scope: { runId: scope.runId, accountId: scope.accountId, mode: "test", purchaseId: scope.purchaseId,
    canonicalPaymentId: sandboxInvoiceIdentity({ scope, invoiceId: scope.firstInvoiceId }), originalEventId: first.eventId,
    buyerUserId: scope.buyerUserId, buyerWorkspaceId: scope.buyerWorkspaceId, referrerUserId: input.referrerUserId,
    referrerWorkspaceId: input.referrerWorkspaceId, enrollmentId: input.enrollmentId, campaignId: input.campaignId,
    campaignRevision: input.campaignRevision, ruleKey: input.ruleKey },
    query: async ({ sql, params }) => {
      const result = await session.prepare(sql).bind(...params).all();
      check(result.success, "checkpoint_query");
      return result.results;
    } });
}

function check(condition: unknown, code: string): asserts condition {
  if (!condition) {
    throw new Error("sandbox_native_renewal:" + code);
  }
}

export interface SandboxNativeRenewalInput {
  scope: SandboxSubscriptionScope; advance: SandboxClockCommand; renewalInvoiceId: string;
  enrollmentId: string; campaignId: string; campaignRevision: number; ruleKey: string;
  referrerUserId: string; referrerWorkspaceId: string;
}
