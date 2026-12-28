import { createBillingLedgerRepo } from "@xsaas/saas-server/modules/billing/repository/index.ts";
/** @aiPurpose Create a real Core admission and native Billing adapters for SQLite and D1 acceptance of financial source closure. */
import { createTestBillingRuntime } from "./billing-runtime";
import { createD1PromotionClaimsRepo, createPromotionReferralPaymentRepo } from "@xsaas/saas-server/modules/promotion/repository/index.ts";
import { createRandomId } from "@xsaas/saas-server/runtime/utils/random-token.ts";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/d1";
import { promotionCampaignTable, promotionCampaignRevisionTable, promotionEnrollmentTable, promotionRewardTable } from "@xsaas/saas-server/modules/promotion/storage/promotion-schema.ts";
import { userTable, teamTable } from "@xsaas/app/db/schema.ts";
import { createCatalogRegistry } from "@xsaas/saas-server/modules/billing/catalog/index.ts";
import { grantFromSource, holdFromSource, revokeFromSource, reverseFromSource } from "@xsaas/saas-server/modules/billing/fulfillment/index.ts";
import { createBillingLedger } from "@xsaas/saas-server/modules/billing/ledger/index.ts";
import { createPromotionClaimsService } from "@xsaas/saas-server/modules/promotion/claims/service.ts";
import { createApplicationPromotionRewards } from "@xsaas/saas-server/composition/promotion/billing.ts";
import type { CampaignTerms } from "@xsaas/saas-server/modules/promotion/contracts.ts";
import type { ReferralPaymentReceipt, ReferralPaymentRule } from "@xsaas/saas-server/modules/promotion/referral-payments/contracts.ts";

const NOW = Date.UTC(2028, 0, 31);
const DAY = 86_400_000;
const PACKAGE = { id: "acceptance-credit", revision: 1 };
const WALLET = { id: "acceptance-wallet", revision: 1 };

export async function createReferralAcceptanceFixture({ database, now, admit = true }: {
  database: D1Database; now: () => number; admit?: boolean;
}) {
  const db = drizzle(database.withSession("first-primary"));
  const buyer = await db.insert(userTable).values({ email: `${crypto.randomUUID()}@example.com`, emailVerified: true, emailVerifiedAt: new Date(NOW) }).returning().get();
  const targetUser = await db.insert(userTable).values({ email: `${crypto.randomUUID()}@example.com`, emailVerified: true, emailVerifiedAt: new Date(NOW) }).returning().get();
  const buyerTeam = await db.insert(teamTable).values({ name: "Buyer", slug: crypto.randomUUID(), personalOwnerId: buyer.id }).returning().get();
  const targetTeam = await db.insert(teamTable).values({ name: "Referrer", slug: crypto.randomUUID(), personalOwnerId: targetUser.id }).returning().get();
  const target = { workspaceId: targetTeam.id };
  const terms = { packageRef: PACKAGE, quantity: 3, budgetUnits: 3, delaySeconds: 0, validitySeconds: 2 * DAY / 1000 };
  const rule: ReferralPaymentRule = { firstPayments: 2, paymentWindowSeconds: 3600, waitingSeconds: 0, combinesWithDiscount: true,
    productRefs: [{ id: "native-product", revision: 1 }], reward: { kind: "fixed_package", terms } };
  const campaignTerms: CampaignTerms = { name: "Acceptance", startsAt: NOW - DAY, endsAt: NOW + DAY,
    limits: { campaignClaims: 10, userClaims: 10, userPeriodClaims: 10, budgetUnits: 30 },
    rules: [{ key: "rebate", kind: "referral_payment", conditions: { personalOnly: true, verifiedOnly: true }, combinesWithReferral: true, referralPayment: rule }] };
  const campaign = await db.insert(promotionCampaignTable).values({ state: "active", draft: campaignTerms, draftVersion: 1,
    activeRevision: 1, createdAt: NOW, updatedAt: NOW }).returning().get();
  await db.insert(promotionCampaignRevisionTable).values({ campaignId: campaign.campaignId, revision: 1, terms: campaignTerms, publishedAt: NOW });
  const enrollment = await db.insert(promotionEnrollmentTable).values({ userId: buyer.id, campaignId: campaign.campaignId,
    campaignRevision: 1, ruleKey: "rebate", sourceKind: "payment", sourceId: crypto.randomUUID(), targetUserId: targetUser.id,
    workspaceId: target.workspaceId, startsAt: NOW, paymentsUntil: NOW + DAY, createdAt: NOW }).returning().get();
  const identity = crypto.randomUUID();
  const award = { identity, canonicalPaymentId: crypto.randomUUID(), ordinal: 1, evidenceId: "payment", originalEligibleMinor: 300,
    refundedEligibleMinor: 0, originalQuantity: 3, retainedQuantity: 3, revokeQuantity: 0, terms, availableAt: NOW };
  const receipt: ReferralPaymentReceipt = { identity, canonicalPaymentId: award.canonicalPaymentId, originalAward: award,
    decision: { status: "eligible", award }, cumulativeRevokeQuantity: 0, admissionFailure: null, admissionAttempted: true,
    rewardId: null, reversalStatus: "none", createdAt: NOW, updatedAt: NOW, version: 1,
    enrollment: { enrollmentId: enrollment.enrollmentId, campaignId: campaign.campaignId, campaignRevision: 1, ruleKey: "rebate",
      buyerUserId: buyer.id, buyerWorkspaceId: buyerTeam.id, registeredAt: NOW, target: { userId: targetUser.id, ...target },
      startsAt: NOW, paymentsUntil: NOW + DAY, providerScope: { provider: "stripe", accountId: "fixture", mode: "test" }, rule } };
  const store = createPromotionReferralPaymentRepo({ database: database.withSession("first-primary") });
  await store.saveReceipt({ receipt, expectedVersion: null });
  const claims = createPromotionClaimsService({ repo: createD1PromotionClaimsRepo({ database: database.withSession("first-primary") }), admissionsEnabled: () => true, now: () => NOW, newId: createRandomId });
  const input = { actor: { userId: buyer.id, personalWorkspaceId: buyerTeam.id, verified: true, suspended: false },
    target: receipt.enrollment.target, campaignId: campaign.campaignId, ruleKey: "rebate", enrollmentId: enrollment.enrollmentId,
    source: { kind: "payment" as const, sourceId: award.canonicalPaymentId }, sourceOccurredAt: NOW, reward: terms,
    periodKey: "payment", requestKey: await store.getRequestKey({ identity }), factAuthorization: { receiptIdentity: identity, receiptVersion: 1 } };
  const admitted = admit ? await claims.claimFromFact(input) : null;
  if (admitted && !admitted.ok) {
    throw new Error(`fixture_admission_${admitted.error.code}`);
  }
  const rewardId = admitted?.ok ? admitted.value.rewards[0].rewardId : "";
  const registry = createCatalogRegistry({ schemaVersion: 1, entitlements: [], wallets: [{ ...WALLET, kind: "credit_wallet", name: "Credits",
    scope: { kind: "workspace" }, unit: { id: "credit", maximum: 1000 }, consumption: "earliest_expiry_first" }],
    packages: [{ ...PACKAGE, kind: "package", name: "Award", effects: [{ id: "credit", kind: "credit_grant", wallet: WALLET,
      amount: 2, eligibility: "explicit_grant", schedule: { kind: "payment_once" }, expiry: { kind: "after_days", days: 2 } }] }],
    products: [], meters: [], sales: [] });
  const runtime = () => createTestBillingRuntime({ database, registry, now: now() });
  const rewards = createApplicationPromotionRewards({ database, now, billing: {
    grant: (command) => grantFromSource({ ...command, runtime: runtime() }), hold: (command) => holdFromSource({ ...command, runtime: runtime() }),
    revoke: (command) => revokeFromSource({ ...command, runtime: runtime() }), reverse: (command) => reverseFromSource({ ...command, runtime: runtime() }),
  } });
  return { database, db, receipt, store, rewards, claims, input, rewardId, target, source: { kind: "promotion" as const, rewardId },
    ledger: createBillingLedger({ repo: createBillingLedgerRepo({ db: drizzle(database.withSession("first-primary")) }), now }),
    async addSibling() {
      const siblingIdentity = crypto.randomUUID();
      const siblingAward = { ...award, identity: siblingIdentity, canonicalPaymentId: crypto.randomUUID() };
      const sibling = { ...receipt, identity: siblingIdentity, canonicalPaymentId: siblingAward.canonicalPaymentId,
        originalAward: siblingAward, decision: { status: "eligible" as const, award: siblingAward } };
      await store.saveReceipt({ receipt: sibling, expectedVersion: null });
      const admittedSibling = await claims.claimFromFact({ ...input,
        source: { kind: "payment", sourceId: sibling.canonicalPaymentId }, requestKey: await store.getRequestKey({ identity: siblingIdentity }),
        factAuthorization: { receiptIdentity: siblingIdentity, receiptVersion: 1 } });
      if (!admittedSibling.ok) {
        throw new Error(`fixture_sibling_${admittedSibling.error.code}`);
      }
      const id = admittedSibling.value.rewards[0].rewardId;
      await rewards.fulfill({ rewardId: id });
      return id;
    },
    row: () => db.select().from(promotionRewardTable).where(eq(promotionRewardTable.rewardId, rewardId)).get(),
  };
}

/** @aiPurpose Pause only the native SQL batch boundary, preserving real D1 statements and rollback behavior. */
export function observeReferralAcceptanceBatches({ database, beforeFunding, afterAcceptance }: {
  database: D1Database; beforeFunding?: () => Promise<void>; afterAcceptance?: () => void;
}): D1Database {
  const queries = new WeakMap<D1PreparedStatement, string>();
  function track({ statement, query }: { statement: D1PreparedStatement; query: string }): D1PreparedStatement {
    const bind = statement.bind.bind(statement);
    statement.bind = (...values: unknown[]) => track({ statement: bind(...values), query });
    queries.set(statement, query);
    return statement;
  }
  function wrapSession(session: D1DatabaseSession): D1DatabaseSession {
    return {
      prepare: (query: string) => track({ statement: session.prepare(query), query }),
      async batch<T>(statements: D1PreparedStatement[]): Promise<D1Result<T>[]> {
        if (statements.some((statement) => queries.get(statement)?.startsWith("INSERT INTO billing_source "))) {
          await beforeFunding?.();
        }
        const result = await session.batch<T>(statements);
        if (statements.some((statement) => queries.get(statement)?.startsWith('update "promotion_referral_payment"'))) {
          afterAcceptance?.();
        }
        return result;
      },
      getBookmark: () => session.getBookmark(),
    };
  }
  const primary = wrapSession(database.withSession("first-primary"));
  return { prepare: primary.prepare, batch: primary.batch,
    exec: (query) => database.exec(query), dump: () => database.dump(),
    withSession: (constraint) => wrapSession(database.withSession(constraint)),
  };
}
