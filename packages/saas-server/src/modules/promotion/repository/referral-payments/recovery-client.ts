/** @aiPurpose Keep bounded recovery selection and readonly progress on the native D1 store. */
import "server-only";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/d1";
import { userTable } from "@xsaas/saas-server/modules/identity/storage/user-schema.ts";
import { promotionReferralPaymentRecoveryTable as attempts } from "@xsaas/saas-server/modules/promotion/storage/promotion-schema.ts";
import { decodeReferralRecoveryReadRows } from "@xsaas/saas-server/modules/promotion/referral-payments/recovery-read.ts";
import { createReferralRecoveryCandidateQuery, createReferralRecoveryReadPlan } from "./recovery-queries";
import type { ReferralPaymentRecoveryRepo } from "./contracts";
export function createD1ReferralPaymentRecoveryRepo({ database }: { database: D1DatabaseSession }): ReferralPaymentRecoveryRepo {
  const session = database;
  const db = drizzle(session);
  return {
    async readBuyer({ buyerId }) {
      const row = await db.select({ id: userTable.id, verified: userTable.emailVerified, bannedAt: userTable.bannedAt }).from(userTable).where(eq(userTable.id, buyerId)).get();
      return row ? { id: row.id, verified: !!row.verified, suspended: row.bannedAt !== null } : null;
    },
    async selectBuyers({ now, limit }) {
      const selection = createReferralRecoveryCandidateQuery({ now, limit });
      return (await session.prepare(selection.sql).bind(...selection.params).all<{ buyerId: string }>()).results;
    },
    async recordAttempt({ buyerId, now }) {
      await db.insert(attempts).values({ buyerUserId: buyerId, lastAttemptAt: now }).onConflictDoUpdate({ target: attempts.buyerUserId, set: { lastAttemptAt: now } });
    },
    async readProgressFacts({ scope, now }) {
      const plan = createReferralRecoveryReadPlan({ scope, now });
      const entries = Object.entries(plan);
      const results = await session.batch(entries.map(([, statement]) => session.prepare(statement.sql).bind(...statement.params)));
      return decodeReferralRecoveryReadRows(Object.fromEntries(entries.map(([key], index) => [key, results[index].results])));
    },
  };
}
