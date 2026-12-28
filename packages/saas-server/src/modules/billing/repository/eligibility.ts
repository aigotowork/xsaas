/** @aiPurpose Map the one live recipient rule to D1 source-funding fences. */
import "server-only";
import { VERIFIED_UNBANNED_USER_PREDICATE } from "@xsaas/saas-server/modules/teams/repository/writes/index.ts";
import type { BillingTarget } from "@xsaas/saas-server/modules/billing/catalog/contracts.ts";
import type { BillingStatement } from "./statements";

/** @aiPurpose Describe the authoritative personal-owner funding predicate. @aiUsage Embed unchanged in primary reads and the ledger's guarded D1 batch. */
export function promotionRecipientGuard({ target, expectedUserId }: {
  target: BillingTarget; expectedUserId?: string;
}): BillingStatement {
  return { query: `EXISTS (SELECT 1 FROM team recipient WHERE recipient.id = ?
    ${expectedUserId === undefined ? "" : 'AND recipient."personalOwnerId" = ?'}
    AND EXISTS (SELECT 1 FROM user WHERE user.id = recipient."personalOwnerId" AND ${VERIFIED_UNBANNED_USER_PREDICATE}))`,
  values: [target.workspaceId, ...(expectedUserId === undefined ? [] : [expectedUserId])] };
}

/** @aiPurpose Read eligibility and its suspension reason without choosing another beneficiary. @aiUsage The ready flag uses the exact predicate later evaluated by the funding batch. */
export function promotionRecipientQuery({ target, expectedUserId }: {
  target: BillingTarget; expectedUserId?: string;
}): BillingStatement {
  const guard = promotionRecipientGuard({ target, expectedUserId });
  return { query: `SELECT (${guard.query}) AS ready, owner."bannedAt" AS "bannedAt"
    FROM team recipient LEFT JOIN user owner ON owner.id = recipient."personalOwnerId"
    WHERE recipient.id = ? ${expectedUserId === undefined ? "" : 'AND recipient."personalOwnerId" = ?'}`,
  values: [...(guard.values ?? []), target.workspaceId, ...(expectedUserId === undefined ? [] : [expectedUserId])] };
}

