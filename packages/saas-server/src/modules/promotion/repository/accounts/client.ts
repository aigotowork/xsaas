/** @aiPurpose Prepare Promotion registration facts for Auth's original atomic identity batch. */
import "server-only";
import type { PromotionAccountRepo } from "./native-contracts";
import { normalizeReferralCode } from "@xsaas/saas-server/modules/promotion/referrals/rules.ts";
import { LIVE_REFERRAL_CODE_PREDICATE } from "../referrals/client";

export function createD1PromotionAccountRepo({ database, now, newId }: { database: D1DatabaseSession; now: () => number; newId: () => string }): PromotionAccountRepo {
  return {
    prepareRegistration(input) {
      const { userId, userEmail, method, candidate, registeredAt = now() } = input;
      if ((!userId && !userEmail) || (userId && userEmail) || !Number.isSafeInteger(registeredAt) || registeredAt < 0) {
        throw new Error("Invalid account registration fact");
      }
      const code = candidate === null ? null : normalizeReferralCode(candidate);
      return [
        database.prepare(`INSERT INTO promotion_registration
          ("registrationId", "userId", method, "registeredAt", "verifiedAt", "personalWorkspaceId",
           "referrerUserId", "referrerWorkspaceId", "referralCode", "offersJson", "processedAt")
          SELECT ?, u.id, ?, ?, NULL, NULL, c."userId", c."workspaceId", c.code, NULL, NULL
          FROM user u LEFT JOIN promotion_referral_code c ON c.code = ? AND c."userId" != u.id AND ${LIVE_REFERRAL_CODE_PREDICATE}
          WHERE ${userId ? "u.id" : "u.email"} = ?
          ON CONFLICT ("userId") DO NOTHING`)
          .bind(newId(), method, registeredAt, code, userId ?? userEmail),
        ...prepareFirstVerificationStatements({ d1: database, userId, userEmail, admissionsEnabled: input.admissionsEnabled }),
      ];
    },
    prepareEmailVerified(input) {
      return prepareFirstVerificationStatements({ d1: database, ...input });
    },
    async recordEmailVerified({ userId, admissionsEnabled }) {
      await database.batch(this.prepareEmailVerified({ userId, admissionsEnabled }));
    },
  };
}

function prepareFirstVerificationStatements({ d1, userId, userEmail, admissionsEnabled }: {
  d1: D1DatabaseSession;
  userId?: string;
  userEmail?: string;
  admissionsEnabled: boolean;
}): D1PreparedStatement[] {
  if ((!userId && !userEmail) || (userId && userEmail)) {
    throw new Error("Invalid first verification fact");
  }
  const column = userId ? "id" : "email";
  const account = userId ?? userEmail;
  return [d1.prepare(`
    UPDATE promotion_registration
    SET verifiedAt = (SELECT emailVerifiedAt FROM user WHERE ${column} = ?),
        offersJson = (
          SELECT json_group_array(json_object(
            'campaignId', c.campaignId, 'campaignRevision', r.revision,
            'ruleKey', json_extract(rule.value, '$.key'), 'terms', json(r.terms)
          ))
          FROM promotion_campaign c
          JOIN promotion_campaign_revision r
            ON r.campaignId = c.campaignId AND r.revision = c.activeRevision
          JOIN json_each(r.terms, '$.rules') rule
          WHERE ? = 1 AND c.state = 'active'
            AND r.publishedAt <= (SELECT emailVerifiedAt FROM user WHERE ${column} = ?)
            AND json_extract(r.terms, '$.startsAt') <= (SELECT emailVerifiedAt FROM user WHERE ${column} = ?)
            AND json_extract(r.terms, '$.endsAt') > (SELECT emailVerifiedAt FROM user WHERE ${column} = ?)
            AND json_extract(rule.value, '$.kind') IN ('onboarding', 'referral_registration', 'referral_payment')
        )
    WHERE userId = (SELECT id FROM user WHERE ${column} = ?) AND verifiedAt IS NULL
      AND EXISTS (SELECT 1 FROM user WHERE ${column} = ? AND emailVerified = 1 AND emailVerifiedAt IS NOT NULL AND bannedAt IS NULL)
  `).bind(account, admissionsEnabled ? 1 : 0, account, account, account, account, account)];
}
