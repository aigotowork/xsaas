/** @aiPurpose D1 rebate receipts with version checks and atomic enrollment provider pinning. */
import "server-only";
import { and, asc, eq, lte, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/d1";
import { promotionReferralPaymentScopeTable as scopes, promotionReferralPaymentTable as receipts } from "@xsaas/saas-server/modules/promotion/storage/promotion-schema.ts";
import type { ProviderScope } from "@xsaas/saas-server/modules/billing/commerce/contracts.ts";

import type { ReferralPaymentReceipt } from "@xsaas/saas-server/modules/promotion/referral-payments/contracts.ts";
import type { ReferralPaymentRepo } from "./contracts";
import { referralPaymentIssuanceStatements } from "./issuance";

import { REFERRAL_PAYMENT_REQUEST_PREFIX, nextReferralPaymentRecovery, REFERRAL_PAYMENT_RECEIPT_LIMIT, REFERRAL_PAYMENT_RECOVERY_LIMIT, REFERRAL_PAYMENT_RECOVERY_RETRY_MS } from "@xsaas/saas-server/modules/promotion/referral-payments/persistence-policy.ts";

/** @aiPurpose Persist source decisions before any Billing effect. @aiUsage A failed pin/CAS must stop caller effects; never assume a batch insert succeeded. */
export function createPromotionReferralPaymentRepo({ database }: { database: D1DatabaseSession }): ReferralPaymentRepo {
  const session = database;
  const db = drizzle(session);
  const store = {
    async getReceipt({ identity }: { identity: string }): Promise<ReferralPaymentReceipt | null> {
      const row = await db.select({ receipt: receipts.receipt }).from(receipts).where(eq(receipts.identity, identity)).get();
      return row?.receipt ?? null;
    },
    async listReceipts({ enrollmentId }: { enrollmentId: string }): Promise<ReferralPaymentReceipt[]> {
      const rows = await db.select({ receipt: receipts.receipt }).from(receipts).where(eq(receipts.enrollmentId, enrollmentId))
        .orderBy(asc(receipts.createdAt), asc(receipts.id)).limit(REFERRAL_PAYMENT_RECEIPT_LIMIT + 1);
      if (rows.length > REFERRAL_PAYMENT_RECEIPT_LIMIT) {
        throw new Error("promotion_rebate_receipt_history_incomplete");
      }
      return rows.map((row) => row.receipt);
    },
    async saveReceipt({ receipt, expectedVersion }: { receipt: ReferralPaymentReceipt; expectedVersion: number | null }): Promise<boolean> {
      const closures = referralPaymentIssuanceStatements({ db, receipt }).map((statement) =>
        session.prepare(statement.query).bind(...(statement.values ?? [])));
      const scope = receipt.enrollment.providerScope;
      const exactPin = sql`EXISTS (SELECT 1 FROM promotion_referral_payment_scope p
        WHERE p."enrollmentId" = ${receipt.enrollment.enrollmentId}
        AND json_extract(p."providerScope", '$.provider') = ${scope.provider}
        AND json_extract(p."providerScope", '$.accountId') = ${scope.accountId}
        AND json_extract(p."providerScope", '$.mode') = ${scope.mode})`;
      const needsPin = receipt.originalAward !== null;
      const mayWrite = needsPin ? exactPin : sql`(NOT EXISTS (SELECT 1 FROM promotion_referral_payment_scope p
        WHERE p."enrollmentId" = ${receipt.enrollment.enrollmentId}) OR ${exactPin})`;
      const pin = db.insert(scopes).values({ enrollmentId: receipt.enrollment.enrollmentId, providerScope: scope,
        createdAt: receipt.createdAt }).onConflictDoNothing().toSQL();
      const recoverAt = nextReferralPaymentRecovery(receipt);
      if (expectedVersion !== null) {
        const update = db.update(receipts).set({ receipt, version: receipt.version, updatedAt: receipt.updatedAt, recoverAt })
          .where(and(eq(receipts.identity, receipt.identity), eq(receipts.version, expectedVersion), mayWrite)).returning({ id: receipts.id }).toSQL();
        return writeReceipt({ statement: session.prepare(update.sql).bind(...update.params), needsPin, pin, closures });
      }
      const guardedInsert = prepareReceiptInsert({ receipt, recoverAt, needsPin });
      return writeReceipt({ statement: guardedInsert, needsPin, pin, closures });
    },
    async getProviderScope({ enrollmentId }: { enrollmentId: string }): Promise<ProviderScope | null> {
      const row = await db.select({ scope: scopes.providerScope }).from(scopes).where(eq(scopes.enrollmentId, enrollmentId)).get();
      return row?.scope ?? null;
    },
    async listDue({ now, limit = REFERRAL_PAYMENT_RECOVERY_LIMIT }: { now: number; limit?: number }): Promise<ReferralPaymentReceipt[]> {
      if (!Number.isSafeInteger(limit) || limit < 1 || limit > REFERRAL_PAYMENT_RECOVERY_LIMIT) {
        throw new Error("promotion_rebate_invalid_recovery_limit");
      }
      const rows = await db.select({ receipt: receipts.receipt }).from(receipts).where(lte(receipts.recoverAt, now))
        .orderBy(asc(receipts.recoverAt), asc(receipts.id)).limit(limit);
      return rows.map((row) => row.receipt);
    },
    async postpone({ identity, now }: { identity: string; now: number }) {
      await db.update(receipts).set({ recoverAt: now + REFERRAL_PAYMENT_RECOVERY_RETRY_MS }).where(eq(receipts.identity, identity));
    },
    async getRequestKey({ identity }: { identity: string }): Promise<string> {
      const row = await db.select({ id: receipts.id }).from(receipts).where(eq(receipts.identity, identity)).get();
      if (!row) {
        throw new Error("promotion_rebate_receipt_missing");
      }
      return `${REFERRAL_PAYMENT_REQUEST_PREFIX}${row.id}`;
    },
    async findAward({ identity }: { identity: string }): Promise<{ rewardId: string } | null> {
      const row = await session.prepare(`SELECT r."rewardId" AS "rewardId" FROM promotion_referral_payment p
        JOIN promotion_claim c ON c."actorUserId" = p."buyerUserId" AND c."requestKey" = ? || p.id
        JOIN promotion_reward r ON r."claimId" = c."claimId" AND r.occurrence = 0
        WHERE p.identity = ? AND c."sourceKind" = 'payment' AND c."sourceId" = p."canonicalPaymentId" LIMIT 1`)
        .bind(REFERRAL_PAYMENT_REQUEST_PREFIX, identity).first<{ rewardId: string }>();
      return row ?? null;
    },
  } satisfies ReferralPaymentRepo;

  async function writeReceipt({ statement, needsPin, pin, closures }: {
    statement: D1PreparedStatement; needsPin: boolean; pin: { sql: string; params: unknown[] }; closures: D1PreparedStatement[];
  }): Promise<boolean> {
    if (needsPin || closures.length > 0) {
      const result = await session.batch([...(needsPin ? [session.prepare(pin.sql).bind(...pin.params)] : []), statement, ...closures]);
      return result[needsPin ? 1 : 0].results.length === 1;
    }
    return (await statement.all()).results.length === 1;
  }

  function prepareReceiptInsert({ receipt, recoverAt, needsPin }: {
    receipt: ReferralPaymentReceipt; recoverAt: number | null; needsPin: boolean;
  }): D1PreparedStatement {
    const scope = receipt.enrollment.providerScope;
    const insert = db.insert(receipts).values({ identity: receipt.identity, enrollmentId: receipt.enrollment.enrollmentId,
      buyerUserId: receipt.enrollment.buyerUserId, canonicalPaymentId: receipt.canonicalPaymentId,
      receipt, version: receipt.version, createdAt: receipt.createdAt, updatedAt: receipt.updatedAt, recoverAt }).toSQL();
    // Preserve Drizzle's runtime ID default while gating this insert on the pin in the same D1 batch.
    const valuesStart = insert.sql.indexOf(" values (");
    if (valuesStart < 0 || !insert.sql.endsWith(")")) {
      throw new Error("promotion_rebate_insert_shape");
    }
    const guarded = `${insert.sql.slice(0, valuesStart)} SELECT ${insert.sql.slice(valuesStart + " values (".length, -1)}
      WHERE (? = 0 AND NOT EXISTS (SELECT 1 FROM promotion_referral_payment_scope p WHERE p."enrollmentId" = ?))
      OR EXISTS (SELECT 1 FROM promotion_referral_payment_scope p WHERE p."enrollmentId" = ?
        AND json_extract(p."providerScope", '$.provider') = ? AND json_extract(p."providerScope", '$.accountId') = ?
        AND json_extract(p."providerScope", '$.mode') = ?) ON CONFLICT DO NOTHING RETURNING id`;
    const guardedInsert = session.prepare(guarded).bind(...insert.params, needsPin ? 1 : 0,
      receipt.enrollment.enrollmentId, receipt.enrollment.enrollmentId, scope.provider, scope.accountId, scope.mode);
    return guardedInsert;
  }

  return store;
}
