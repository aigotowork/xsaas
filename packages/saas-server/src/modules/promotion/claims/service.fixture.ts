/** @aiPurpose Execute real Promotion SQL on an isolated SQLite database with explicit before-batch race injection. */
import { DatabaseSync } from "node:sqlite";
import { afterEach, beforeEach } from "vitest";
import { initializeSqliteTables } from "@xsaas/app/tests/fixtures/sqlite-d1.ts";
import { promotionCampaignTable, promotionCampaignRevisionTable, promotionClaimTable, promotionRewardTable, promotionEnrollmentTable, promotionCodeTable, promotionCodeBatchTable, promotionCheckoutAdmissionTable, promotionReferralPaymentTable } from "@xsaas/saas-server/modules/promotion/storage/promotion-schema.ts";
import type { CampaignTerms, PromotionClaimInput, PromotionFactClaimInput, PromotionResult } from "../contracts";
import type { ReferralPaymentReceipt } from "../referral-payments/contracts";

export const runtime = { database: undefined as unknown };
export const NOW = Date.UTC(2026, 10, 1, 10);
export let sqlite: DatabaseSync;
export const race: { beforeBatch?: () => void } = {};

beforeEach(() => {
  race.beforeBatch = undefined;
  sqlite = new DatabaseSync(":memory:");
  initializeSqliteTables({ sqlite, tables: [promotionCampaignTable, promotionCampaignRevisionTable, promotionClaimTable, promotionRewardTable, promotionEnrollmentTable, promotionCodeTable, promotionCodeBatchTable, promotionCheckoutAdmissionTable, promotionReferralPaymentTable] });
  const session = {
    prepare,
    async batch(statements: ReturnType<typeof prepare>[]) {
      race.beforeBatch?.();
      race.beforeBatch = undefined;
      sqlite.exec("BEGIN");
      try {
        const results = statements.map((statement) => statement.run());
        sqlite.exec("COMMIT");
        return results;
      } catch (error) {
        sqlite.exec("ROLLBACK");
        throw error;
      }
    },
  };
  runtime.database = { withSession: () => session };
});
afterEach(() => sqlite.close());

/** @aiUsage Insert the chosen frozen campaign terms into the isolated test database. */
export function setup({ campaignClaims = 100, userClaims = 100, userPeriodClaims = 100, budgetUnits = 1000, rolling = false, finite = false, redemption = false, onboarding = false, payment = false, paymentQuantity = 1 }: {
  campaignClaims?: number; userClaims?: number; userPeriodClaims?: number; budgetUnits?: number; rolling?: boolean; finite?: boolean; redemption?: boolean; onboarding?: boolean; payment?: boolean; paymentQuantity?: number;
}) {
  const terms: CampaignTerms = { name: "SQL admission", startsAt: NOW - 1, endsAt: payment ? NOW + 1000 : NOW + 400_000_000,
    limits: { campaignClaims, userClaims, userPeriodClaims, budgetUnits }, rules: [{ key: "claim", kind: payment ? "referral_payment" : redemption ? "redeem_package" : onboarding ? "onboarding" : "check_in",
      conditions: { verifiedOnly: true, personalOnly: true }, combinesWithReferral: false,
      ...(!payment && !redemption && !onboarding ? { checkIn: rolling ? { kind: "rolling" as const, intervalSeconds: 3600 } : { kind: "calendar_day" as const, timeZone: "UTC" } } : {}),
      ...(payment ? { referralPayment: { firstPayments: 3, paymentWindowSeconds: 3600, waitingSeconds: 30, combinesWithDiscount: true,
        productRefs: [{ id: "unit-product", revision: 1 }], reward: { kind: "fixed_package" as const,
          terms: { packageRef: { id: "unit-reward", revision: 1 }, quantity: paymentQuantity, budgetUnits: 10, delaySeconds: 0, validitySeconds: 604_800 } } } } : {}),
      reward: { packageRef: { id: "unit-reward", revision: 1 }, quantity: 1, budgetUnits: 10, delaySeconds: 0, validitySeconds: 604_800 },
      ...(finite ? { schedule: { interval: "day" as const, every: 1, occurrences: 3 } } : {}) }] };
  sqlite.prepare("INSERT INTO promotion_campaign VALUES ('campaign','active',?,1,1,?,?)").run(JSON.stringify(terms), NOW, NOW);
  sqlite.prepare("INSERT INTO promotion_campaign_revision VALUES ('revision','campaign',1,?,?)").run(JSON.stringify(terms), NOW);
}

/** @aiUsage Build a scoped claim with stable actor and request identity. */
export function command({ user, key }: { user: string; key: string }): PromotionClaimInput {
  return { actor: { userId: user, personalWorkspaceId: `personal-${user}`, verified: true, suspended: false },
    target: { userId: user, workspaceId: `personal-${user}` }, campaignId: "campaign", ruleKey: "claim",
    source: { kind: "check_in", sourceId: key }, requestKey: key, periodKey: "day:2026-11-01" };
}

/** @aiUsage Persist the original enrollment and award-bearing payment authorization. */
export function paymentFixture({ partial = false }: { partial?: boolean }): { input: PromotionFactClaimInput; receipt: ReferralPaymentReceipt } {
  setup({ payment: true, paymentQuantity: partial ? 2 : 1 });
  sqlite.prepare(`INSERT INTO promotion_enrollment ("enrollmentId","userId","campaignId","ruleKey","campaignRevision","sourceKind","sourceId","targetUserId","workspaceId","startsAt","paymentsUntil","createdAt")
    VALUES ('payment-enrollment','buyer','campaign','claim',1,'payment','registration','referrer','personal-referrer',?,?,?)`).run(NOW, NOW + 3_600_000, NOW);
  const input: PromotionFactClaimInput = { ...command({ user: "buyer", key: "referral-payment:receipt-id" }), enrollmentId: "payment-enrollment",
    target: { userId: "referrer", workspaceId: "personal-referrer" }, source: { kind: "payment", sourceId: "canonical-payment" },
    sourceOccurredAt: NOW + 600_000, reward: { packageRef: { id: "unit-reward", revision: 1 }, quantity: partial ? 2 : 1, budgetUnits: 10, delaySeconds: 30, validitySeconds: 604_800 },
    factAuthorization: { receiptIdentity: "receipt-identity", receiptVersion: 1 } };
  const terms: CampaignTerms = JSON.parse(String(sqlite.prepare('SELECT terms FROM promotion_campaign_revision').get()?.terms));
  const award = { identity: "receipt-identity", canonicalPaymentId: "canonical-payment", ordinal: 1, evidenceId: "payment-evidence",
    originalEligibleMinor: 100, refundedEligibleMinor: partial ? 50 : 0, originalQuantity: input.reward.quantity,
    retainedQuantity: 1, revokeQuantity: partial ? 1 : 0, terms: structuredClone(input.reward),
    availableAt: input.sourceOccurredAt + input.reward.delaySeconds * 1000 };
  const receipt: ReferralPaymentReceipt = { identity: award.identity, canonicalPaymentId: award.canonicalPaymentId,
    enrollment: { enrollmentId: "payment-enrollment", campaignId: "campaign", campaignRevision: 1, ruleKey: "claim", buyerUserId: "buyer", buyerWorkspaceId: "personal-buyer",
      target: { userId: "referrer", workspaceId: "personal-referrer" }, startsAt: NOW, paymentsUntil: NOW + 3_600_000,
      providerScope: { provider: "stripe", accountId: "test-account", mode: "test" }, registeredAt: NOW - 1000, rule: terms.rules[0].referralPayment! },
    decision: { status: "eligible", award }, originalAward: award, cumulativeRevokeQuantity: award.revokeQuantity,
    admissionFailure: null, admissionAttempted: true, rewardId: null, reversalStatus: "none", createdAt: NOW, updatedAt: NOW, version: 1 };
  sqlite.prepare(`INSERT INTO promotion_referral_payment (id,identity,"enrollmentId","buyerUserId","canonicalPaymentId",receipt,version,"createdAt","updatedAt")
    VALUES ('receipt-id',?,'payment-enrollment','buyer','canonical-payment',?,1,?,?)`).run(receipt.identity, JSON.stringify(receipt), NOW, NOW);
  return { input, receipt };
}

/** @aiUsage Mutate the persisted synthetic receipt to simulate a newer worker or review. */
export function updatePaymentReceipt(receipt: ReferralPaymentReceipt): void {
  sqlite.prepare('UPDATE promotion_referral_payment SET receipt=?,version=?,"canonicalPaymentId"=? WHERE identity=?')
    .run(JSON.stringify(receipt), receipt.version, receipt.canonicalPaymentId, receipt.identity);
}

/** @aiUsage Require success when a test is asserting the accepted branch. */
export function value<T>(result: PromotionResult<T>): T {
  if (!result.ok) {
    throw new Error(`Unexpected refusal: ${result.error.code}`);
  }
  return result.value;
}

/** @aiUsage Read actual claim, reward and reserved-budget totals from the test database. */
export function counts() {
  const claims = sqlite.prepare('SELECT COUNT(*) AS claims,COALESCE(SUM(budgetUnits),0) AS budget FROM promotion_claim').get();
  return { claims: Number(claims?.claims), budget: Number(claims?.budget), rewards: Number(sqlite.prepare('SELECT COUNT(*) AS rewards FROM promotion_reward').get()?.rewards) };
}

function prepare(sql: string) {
  let bindings: (string | number | null)[] = [];
  const statement = {
    bind(...values: (string | number | null)[]) { bindings = values; return statement; },
    async first() { return sqlite.prepare(sql).get(...bindings) ?? null; },
    async all() { return { results: sqlite.prepare(sql).all(...bindings) }; },
    run() {
      const result = sqlite.prepare(sql).run(...bindings);
      return { success: true, results: [], meta: { changes: Number(result.changes) } };
    },
  };
  return statement;
}
