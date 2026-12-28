/** @aiPurpose Persist immutable Billing payment evidence and provide scoped trusted reads. */
import "server-only";
import { and, asc, desc, eq, gt, inArray } from "drizzle-orm";
import type { DrizzleD1Database } from "drizzle-orm/d1";
import { commercePaymentHistoryTable as histories, commercePaymentSnapshotTable as snapshots } from "@xsaas/saas-server/modules/promotion/storage/promotion-schema.ts";
import type { BillingPaymentFactsRepo } from "./contracts";
import { mergePaymentSnapshots } from "@xsaas/saas-server/modules/billing/commerce/facts/summary.ts";

export const MAX_SNAPSHOTS_PER_PAYMENT = 500;
const MAX_HISTORY_PAGE_SNAPSHOTS = 5_000;
const HISTORY_PAGE_LIMIT = 100;

/** @aiPurpose Create payment fact persistence for one injected D1 session. @aiUsage Consumers authorize before exposing customer projections. */
export function createBillingPaymentFactsRepo({ db }: { db: DrizzleD1Database }): BillingPaymentFactsRepo {
  return {
    async persistSnapshot({ snapshot, now }) {
      await db.insert(snapshots).values({ provider: snapshot.provider, accountId: snapshot.accountId, providerMode: snapshot.mode,
        paymentId: snapshot.paymentId, eventId: snapshot.eventId, buyerId: snapshot.buyerId, workspaceId: snapshot.target.workspaceId,
        eventCreatedAt: snapshot.eventCreatedAt, observedAt: snapshot.observedAt, snapshot, createdAt: now }).onConflictDoNothing();
    },
    async getPaymentEvidence({ scope, paymentId, eventId }) {
      const rows = await db.select({ snapshot: snapshots.snapshot }).from(snapshots).where(and(
        eq(snapshots.provider, scope.provider), eq(snapshots.accountId, scope.accountId), eq(snapshots.providerMode, scope.mode),
        eq(snapshots.paymentId, paymentId))).orderBy(desc(snapshots.observedAt), desc(snapshots.id)).limit(MAX_SNAPSHOTS_PER_PAYMENT + 1);
      return { original: rows.find((row) => row.snapshot.eventId === eventId)?.snapshot ?? null,
        observations: rows.map((row) => row.snapshot), complete: rows.length <= MAX_SNAPSHOTS_PER_PAYMENT };
    },
    async getPayment({ paymentId }) {
      const rows = await db.select({ snapshot: snapshots.snapshot }).from(snapshots).where(eq(snapshots.paymentId, paymentId))
        .orderBy(desc(snapshots.observedAt), desc(snapshots.id)).limit(MAX_SNAPSHOTS_PER_PAYMENT + 1);
      return mergePaymentSnapshots({ snapshots: rows.map((row) => row.snapshot), complete: rows.length <= MAX_SNAPSHOTS_PER_PAYMENT });
    },
    async listPayments({ buyerId, scope, limit = 50, cursor }) {
      if (!Number.isSafeInteger(limit) || limit < 1 || limit > HISTORY_PAGE_LIMIT) {
        throw new Error("payment_history_invalid_limit");
      }
      const ids = await db.select({ paymentId: snapshots.paymentId }).from(snapshots)
        .where(and(eq(snapshots.buyerId, buyerId), scope ? and(eq(snapshots.provider, scope.provider), eq(snapshots.accountId, scope.accountId),
          eq(snapshots.providerMode, scope.mode)) : undefined, cursor ? gt(snapshots.paymentId, cursor) : undefined))
        .groupBy(snapshots.paymentId).orderBy(asc(snapshots.paymentId)).limit(limit + 1);
      const selected = ids.slice(0, limit).map((row) => row.paymentId);
      const rows = selected.length > 0 ? await db.select({ snapshot: snapshots.snapshot }).from(snapshots)
        .where(and(eq(snapshots.buyerId, buyerId), inArray(snapshots.paymentId, selected)))
        .orderBy(desc(snapshots.observedAt), desc(snapshots.id)).limit(MAX_HISTORY_PAGE_SNAPSHOTS + 1) : [];
      const coverage = await db.select().from(histories).where(and(eq(histories.buyerId, buyerId), scope ? and(eq(histories.provider, scope.provider),
        eq(histories.accountId, scope.accountId), eq(histories.providerMode, scope.mode)) : undefined));
      const complete = rows.length <= MAX_HISTORY_PAGE_SNAPSHOTS;
      const payments = selected.flatMap((paymentId) => {
        const snapshot = mergePaymentSnapshots({ snapshots: rows.filter((row) => row.snapshot.paymentId === paymentId).map((row) => row.snapshot), complete });
        return snapshot ? [snapshot] : [];
      });
      return { payments, nextCursor: ids.length > limit ? selected.at(-1) ?? null : null,
        paymentsComplete: complete && payments.length === selected.length,
        historyComplete: complete && coverage.length === 1 && coverage[0].stage === "complete"
          && payments.every((payment) => coverage[0].customerIds.includes(payment.customerId)),
        completeThrough: coverage.length === 1 && coverage[0].stage === "complete" ? coverage[0].completeThrough : null };
    },
  };
}
