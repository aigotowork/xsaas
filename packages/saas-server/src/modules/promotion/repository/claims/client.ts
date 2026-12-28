/** @aiPurpose Keep claim admission, code caps, payment authorization and rewards in one guarded D1 batch. */
import "server-only";
import type { promotionClaimTable, promotionEnrollmentTable, promotionRewardTable } from "@xsaas/saas-server/modules/promotion/storage/promotion-schema.ts";
import { createRandomId } from "@xsaas/saas-server/runtime/utils/random-token.ts";
import { promotionCursor, promotionPage } from "@xsaas/saas-server/modules/promotion/queries/pagination.ts";
import { promotionUsageQuery } from "@xsaas/saas-server/modules/promotion/repository/queries/usage.ts";
import { promotionAdmissionKey } from "@xsaas/saas-server/modules/promotion/claims/policy.ts";
import { commandParameters } from "@xsaas/saas-server/modules/promotion/claims/parameters.ts";
import type { AdmissionInput, AdmissionPlan, PromotionClaimContext } from "@xsaas/saas-server/modules/promotion/claims/model.ts";
import type { PromotionClaimsRepo } from "./contracts";
import type { CampaignRevision, CampaignState, CampaignTerms, PromotionClaim, PromotionClaimInput, PromotionClaimReceipt, PromotionFactClaimInput, PromotionFailure, PromotionFailureCode, PromotionResult, PromotionReward, PromotionRule, PromotionUsage } from "@xsaas/saas-server/modules/promotion/contracts.ts";

export function createD1PromotionClaimsRepo({ database }: { database: D1DatabaseSession }): PromotionClaimsRepo {
  const db = database;
  async function receipt({ claim, replayed }: { claim: ClaimRow; replayed: boolean }): Promise<PromotionClaimReceipt> {
    const rewards = await db.prepare('SELECT * FROM promotion_reward WHERE "claimId" = ? ORDER BY occurrence').bind(claim.claimId).all<RewardRow>();
    return { claim: claimFromRow(claim), rewards: rewards.results.map(rewardFromRow), replayed };
  }
  return {
    async findRequest({ actorUserId, requestKey }) {
      const row = await db.prepare('SELECT * FROM promotion_claim WHERE "actorUserId" = ? AND "requestKey" = ?').bind(actorUserId, requestKey).first<ClaimRow>();
      return row ? { parameters: row.parameters, claim: claimFromRow(row) } : null;
    },
    async readReceipt({ claim, replayed }) {
      const rewards = await db.prepare('SELECT * FROM promotion_reward WHERE "claimId" = ? ORDER BY occurrence').bind(claim.claimId).all<RewardRow>();
      return { claim, rewards: rewards.results.map(rewardFromRow), replayed };
    },
    async readLatest(input) {
      const row = await latestRow({ db, input });
      return row ? claimFromRow(row) : null;
    },
    readContext: (input) => admissionContext({ db, input }),
    async readFactHold({ input, revision }) {
      const authorization = factAuthorizationQuery({ input, revision });
      const fact = await db.prepare(`SELECT json_extract(p.receipt, '$.decision.award.revokeQuantity') AS "revokeQuantity"
        FROM promotion_referral_payment p WHERE ${authorization.query}`).bind(...authorization.values).first<{ revokeQuantity: number }>();
      return fact ? fact.revokeQuantity > 0 : null;
    },
    async readUsage({ input, rule }) {
      const query = usageQuery({ input, rule });
      const usage = await db.prepare(query.query).bind(...query.values).first<PromotionUsage & { alreadyClaimed: number }>();
      if (!usage) {
        throw new Error("promotion_usage_unavailable");
      }
      return usage;
    },
    codeFailure: (input) => codeQualificationFailure({ db, ...input }),
    async commit({ plan, claimId }) {
      const results = await db.batch(admissionStatements({ db, plan, claimId }));
      return results[0].meta.changes === 1;
    },
    async hasAdmission({ admissionKey }) {
      return !!await db.prepare('SELECT 1 FROM promotion_claim WHERE "admissionKey" = ?').bind(admissionKey).first();
    },
    async getMine({ actor, claimId }) {
      const row = await db.prepare('SELECT * FROM promotion_claim WHERE "claimId" = ? AND "actorUserId" = ?').bind(claimId, actor.userId).first<ClaimRow>();
      return row ? receipt({ claim: row, replayed: true }) : null;
    },
    async listMine({ actor, page }) {
      const pagination = promotionPage(page);
      const rows = await db.prepare(`SELECT * FROM promotion_claim WHERE "actorUserId" = ?
        ${pagination.before ? 'AND ("createdAt" < ? OR ("createdAt" = ? AND "claimId" < ?))' : ""}
        ORDER BY "createdAt" DESC, "claimId" DESC LIMIT ?`)
        .bind(actor.userId, ...(pagination.before ? [pagination.before.createdAt, pagination.before.createdAt, pagination.before.id] : []), pagination.limit + 1).all<ClaimRow>();
      const items = rows.results.slice(0, pagination.limit).map(claimFromRow);
      const last = items.at(-1);
      return { items, nextCursor: rows.results.length > pagination.limit && last ? promotionCursor({ createdAt: last.createdAt, id: last.claimId }) : null };
    },
    async getLatestForRule(input) {
      const row = await latestRow({ db, input });
      return row ? receipt({ claim: row, replayed: true }) : null;
    },
  };
}

async function admissionContext({ db, input }: { db: D1DatabaseSession; input: AdmissionInput }): Promise<PromotionResult<PromotionClaimContext>> {
  const enrollment = input.enrollmentId ? await db.prepare('SELECT * FROM promotion_enrollment WHERE "enrollmentId" = ?').bind(input.enrollmentId).first<EnrollmentRow>() : null;
  if (input.enrollmentId && (!enrollment || enrollment.userId !== input.actor.userId || enrollment.campaignId !== input.campaignId
    || enrollment.ruleKey !== input.ruleKey || enrollment.targetUserId !== input.target.userId || enrollment.workspaceId !== input.target.workspaceId)) {
    return failure("target_mismatch");
  }
  const record = await db.prepare(`SELECT c.state, c."activeRevision", r.revision, r.terms, r."publishedAt"
    FROM promotion_campaign c JOIN promotion_campaign_revision r ON r."campaignId" = c."campaignId"
    AND r.revision = COALESCE(?, c."activeRevision") WHERE c."campaignId" = ?`)
    .bind(enrollment?.campaignRevision ?? null, input.campaignId).first<RevisionRow>();
  if (!record) {
    return failure("not_found");
  }
  const revision: CampaignRevision = { ...JSON.parse(record.terms) as CampaignTerms,
    campaignId: input.campaignId, revision: record.revision, publishedAt: record.publishedAt };
  return { ok: true, value: { enrollment, revision, state: record.state } };
}

async function codeQualificationFailure({ db, input, rule, timestamp }: {
  db: D1DatabaseSession; input: PromotionClaimInput; rule: PromotionRule; timestamp: number;
}): Promise<PromotionFailure | undefined> {
  if (!input.codeId && rule.kind !== "redeem_package") {
    return undefined;
  }
  if (!input.codeId) {
    return { code: "not_eligible" };
  }
  const code = codeAdmissionQuery({ input, timestamp });
  const status = await db.prepare(`SELECT status.*, c."startsAt" FROM (${code.query}) status JOIN promotion_code c ON c."codeId" = ?`)
    .bind(...code.values, input.codeId).first<{ codeStatus: string; startsAt: number }>();
  if (status?.codeStatus === "ready") {
    return undefined;
  }
  if (status?.codeStatus === "not_started") {
    return { code: "not_started", retryAt: status.startsAt };
  }
  return { code: status?.codeStatus === "ended" ? "ended" : status?.codeStatus === "limit_reached" ? "limit_reached" : "not_active" };
}

function admissionStatements({ db, plan, claimId }: { db: D1DatabaseSession; plan: AdmissionPlan; claimId: string }): D1PreparedStatement[] {
  const { input, revision, enrollment, timestamp } = plan;
  const guards = admissionGuards({ plan, claimId });
  const claim = db.prepare(`INSERT INTO promotion_claim
    ("claimId","campaignId","campaignRevision","ruleKey","actorUserId","targetUserId","workspaceId","sourceKind","sourceId",
    "periodKey","admissionKey","requestKey",parameters,"codeId","budgetUnits","createdAt")
    SELECT ?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,? WHERE ${guards.query}
    ON CONFLICT DO NOTHING`).bind(claimId, input.campaignId, revision.revision, input.ruleKey, input.actor.userId, input.target.userId,
      input.target.workspaceId, input.source.kind, input.source.sourceId, input.periodKey, promotionAdmissionKey({ input, rule: plan.rule }),
      input.requestKey, commandParameters(input), input.codeId ?? null, plan.budgetUnits, timestamp, ...guards.values);
  const statements = [claim];
  for (const occurrence of plan.occurrences) {
    statements.push(rewardStatement({ db, plan, claimId, occurrence }));
  }
  if (enrollment && !plan.isPaymentFact) {
    statements.push(db.prepare(`UPDATE promotion_enrollment SET "claimId" = ? WHERE "enrollmentId" = ? AND "claimId" IS NULL
      AND EXISTS (SELECT 1 FROM promotion_claim WHERE "claimId" = ?)`)
      .bind(claimId, enrollment.enrollmentId, claimId));
  }
  return statements;
}

function admissionGuards({ plan, claimId }: { plan: AdmissionPlan; claimId: string }): Statement {
  const { input, revision, enrollment, timestamp } = plan;
  const usage = usageQuery({ input, rule: plan.rule });
  const guards: Statement = { query: `EXISTS (SELECT 1 FROM promotion_campaign c WHERE c."campaignId" = ?
    ${plan.committedTerms ? "" : "AND c.state = 'active'"}
    ${enrollment ? "" : 'AND c."activeRevision" = ?'})`, values: [input.campaignId, ...(enrollment ? [] : [revision.revision])] };
  if (enrollment) {
    guards.query += ` AND EXISTS (SELECT 1 FROM promotion_enrollment e WHERE e."enrollmentId" = ? AND e."userId" = ?
      AND e."campaignId" = ? AND e."campaignRevision" = ? AND e."ruleKey" = ? AND e."targetUserId" = ? AND e."workspaceId" = ?
      ${plan.isPaymentFact ? "" : 'AND (e."claimId" IS NULL OR e."claimId" = ?)'} )`;
    guards.values.push(enrollment.enrollmentId, input.actor.userId, input.campaignId, revision.revision, input.ruleKey,
      input.target.userId, input.target.workspaceId, ...(plan.isPaymentFact ? [] : [claimId]));
  }
  guards.query += ` AND (SELECT "campaignClaims" < ? AND "userClaims" < ? AND "userPeriodClaims" < ? AND "budgetUnits" <= ? FROM (${usage.query}))`;
  guards.values.push(revision.limits.campaignClaims, revision.limits.userClaims, revision.limits.userPeriodClaims,
    revision.limits.budgetUnits - plan.budgetUnits, ...usage.values);
  if (plan.rule.checkIn?.kind === "rolling") {
    guards.query += ` AND COALESCE((SELECT "claimId" FROM promotion_claim WHERE "campaignId" = ? AND "ruleKey" = ? AND "actorUserId" = ?
      ORDER BY "createdAt" DESC, "claimId" DESC LIMIT 1), '') = ?
      AND COALESCE((SELECT MAX("createdAt") FROM promotion_claim WHERE "campaignId" = ? AND "ruleKey" = ? AND "actorUserId" = ?), ?) <= ?`;
    guards.values.push(input.campaignId, input.ruleKey, input.actor.userId, input.previousClaimId ?? "",
      input.campaignId, input.ruleKey, input.actor.userId, timestamp - plan.rule.checkIn.intervalSeconds * 1000,
      timestamp - plan.rule.checkIn.intervalSeconds * 1000);
  }
  if (input.codeId) {
    const code = codeAdmissionQuery({ input, timestamp });
    guards.query += ` AND (${code.query}) = 'ready'`;
    guards.values.push(...code.values);
  }
  if ("reward" in input) {
    const authorization = factAuthorizationQuery({ input, revision: revision.revision });
    guards.query += ` AND EXISTS (SELECT 1 FROM promotion_referral_payment p WHERE ${authorization.query})`;
    guards.values.push(...authorization.values);
  }
  return guards;
}

function rewardStatement({ db, plan, claimId, occurrence }: {
  db: D1DatabaseSession; plan: AdmissionPlan; claimId: string; occurrence: AdmissionPlan["occurrences"][number];
}): D1PreparedStatement {
  const { input, revision, timestamp } = plan;
  return db.prepare(`INSERT INTO promotion_reward
      ("rewardId","claimId","campaignId","campaignRevision","ruleKey","sourceKind","sourceId","targetUserId","workspaceId",
      "packageId","packageRevision",quantity,"budgetUnits","startsAt","expiresAt",occurrence,status,"fulfillmentIds","lastError",
      "attemptCount","nextAttemptAt","createdAt","updatedAt","canceledAt")
      SELECT ?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,'[]',?,0,?,?,?,NULL
      WHERE EXISTS (SELECT 1 FROM promotion_claim WHERE "claimId" = ?)
      ON CONFLICT DO NOTHING`).bind(createRandomId(), claimId, input.campaignId, revision.revision, input.ruleKey,
        input.source.kind, input.source.sourceId, input.target.userId, input.target.workspaceId, occurrence.packageRef.id,
        occurrence.packageRef.revision, occurrence.quantity, occurrence.budgetUnits, occurrence.startsAt, occurrence.expiresAt,
        occurrence.occurrence, plan.initialRewardHold ? "blocked" : "pending", plan.initialRewardHold ? "source_hold_pending" : null,
        plan.initialRewardHold ? timestamp : occurrence.startsAt, timestamp, timestamp, claimId);
}

function usageQuery({ input, rule }: { input: PromotionClaimInput; rule: PromotionRule }): Statement {
  return promotionUsageQuery({ campaignIds: [input.campaignId], actorUserId: input.actor.userId,
    periodKey: input.periodKey, admissionKey: promotionAdmissionKey({ input, rule }) });
}

function factAuthorizationQuery({ input, revision }: { input: PromotionFactClaimInput; revision: number }): Statement {
  return {
    query: `p.identity = ? AND p.version = ? AND p."enrollmentId" = ? AND p."buyerUserId" = ? AND p."canonicalPaymentId" = ?
      AND 'referral-payment:' || p.id = ?
      AND json_extract(p.receipt, '$.decision.status') IN ('eligible','waiting')
      AND json_extract(p.receipt, '$.decision.award.identity') = p.identity
      AND json_extract(p.receipt, '$.decision.award.canonicalPaymentId') = p."canonicalPaymentId"
      AND json_extract(p.receipt, '$.enrollment.campaignId') = ?
      AND json_extract(p.receipt, '$.enrollment.campaignRevision') = ?
      AND json_extract(p.receipt, '$.enrollment.ruleKey') = ?
      AND json_extract(p.receipt, '$.enrollment.target.userId') = ?
      AND json_extract(p.receipt, '$.enrollment.target.workspaceId') = ?
      AND json_extract(p.receipt, '$.decision.award.terms.packageRef.id') = ?
      AND json_extract(p.receipt, '$.decision.award.terms.packageRef.revision') = ?
      AND json_extract(p.receipt, '$.decision.award.terms.quantity') = ?
      AND json_extract(p.receipt, '$.decision.award.terms.budgetUnits') = ?
      AND json_extract(p.receipt, '$.decision.award.terms.delaySeconds') = ?
      AND json_extract(p.receipt, '$.decision.award.terms.validitySeconds') IS ?
      AND json_extract(p.receipt, '$.decision.award.availableAt') = ?
      AND json_extract(p.receipt, '$.decision.award.originalQuantity') = ?
      AND json_type(p.receipt, '$.decision.award.retainedQuantity') = 'integer'
      AND json_extract(p.receipt, '$.decision.award.retainedQuantity') > 0
      AND json_type(p.receipt, '$.decision.award.revokeQuantity') = 'integer'
      AND json_extract(p.receipt, '$.decision.award.revokeQuantity') BETWEEN 0 AND ?
      AND json_extract(p.receipt, '$.decision.award.retainedQuantity') + json_extract(p.receipt, '$.decision.award.revokeQuantity') = ?`,
    values: [input.factAuthorization.receiptIdentity, input.factAuthorization.receiptVersion, input.enrollmentId ?? null,
      input.actor.userId, input.source.sourceId, input.requestKey, input.campaignId, revision, input.ruleKey,
      input.target.userId, input.target.workspaceId, input.reward.packageRef.id, input.reward.packageRef.revision,
      input.reward.quantity, input.reward.budgetUnits, input.reward.delaySeconds, input.reward.validitySeconds ?? null,
      input.sourceOccurredAt + input.reward.delaySeconds * 1000, input.reward.quantity, input.reward.quantity, input.reward.quantity],
  };
}

function codeAdmissionQuery({ input, timestamp }: { input: PromotionClaimInput; timestamp: number }): Statement {
  return { query: `SELECT CASE
    WHEN c."disabledAt" IS NOT NULL OR b."disabledAt" IS NOT NULL THEN 'not_active'
    WHEN c."startsAt" > ? THEN 'not_started'
    WHEN c."endsAt" <= ? THEN 'ended'
    WHEN (SELECT COUNT(*) FROM promotion_claim u WHERE u."codeId" = c."codeId") >= c."maximumClaims"
      OR (SELECT COUNT(*) FROM promotion_claim u WHERE u."codeId" = c."codeId" AND u."actorUserId" = ?) >= c."maximumUserClaims"
      OR (SELECT COUNT(*) FROM promotion_claim u JOIN promotion_code bc ON bc."codeId" = u."codeId" WHERE bc."batchId" = b."batchId") >= b."maximumClaims"
      THEN 'limit_reached' ELSE 'ready' END AS "codeStatus"
    FROM promotion_code c JOIN promotion_code_batch b ON b."batchId" = c."batchId"
    WHERE c."codeId" = ? AND c."campaignId" = ? AND c."ruleKey" = ?`, values: [timestamp, timestamp, input.actor.userId, input.codeId ?? null, input.campaignId, input.ruleKey] };
}

function latestRow({ db, input }: { db: D1DatabaseSession; input: { actor: { userId: string }; campaignId: string; ruleKey: string } }): Promise<ClaimRow | null> {
  return db.prepare('SELECT * FROM promotion_claim WHERE "campaignId" = ? AND "ruleKey" = ? AND "actorUserId" = ? ORDER BY "createdAt" DESC, "claimId" DESC LIMIT 1')
    .bind(input.campaignId, input.ruleKey, input.actor.userId).first<ClaimRow>();
}

function claimFromRow(row: ClaimRow): PromotionClaim {
  return { claimId: row.claimId, campaignId: row.campaignId, campaignRevision: row.campaignRevision, ruleKey: row.ruleKey,
    actorUserId: row.actorUserId, target: { userId: row.targetUserId, workspaceId: row.workspaceId },
    source: { kind: row.sourceKind, sourceId: row.sourceId }, periodKey: row.periodKey, requestKey: row.requestKey, createdAt: row.createdAt };
}

function rewardFromRow(row: RewardRow): PromotionReward {
  return { rewardId: row.rewardId, claimId: row.claimId, campaignId: row.campaignId, campaignRevision: row.campaignRevision,
    ruleKey: row.ruleKey, source: { kind: row.sourceKind, sourceId: row.sourceId }, target: { userId: row.targetUserId, workspaceId: row.workspaceId },
    packageRef: { id: row.packageId, revision: row.packageRevision }, quantity: row.quantity, budgetUnits: row.budgetUnits,
    startsAt: row.startsAt, expiresAt: row.expiresAt, status: row.status, createdAt: row.createdAt };
}

function failure<T>(code: PromotionFailureCode): PromotionResult<T> {
  return { ok: false, error: { code } };
}

type ClaimRow = typeof promotionClaimTable.$inferSelect;
type RewardRow = typeof promotionRewardTable.$inferSelect;
type EnrollmentRow = typeof promotionEnrollmentTable.$inferSelect;
interface RevisionRow { state: CampaignState; activeRevision: number | null; revision: number; terms: string; publishedAt: number }
interface Statement { query: string; values: (string | number | null)[] }
