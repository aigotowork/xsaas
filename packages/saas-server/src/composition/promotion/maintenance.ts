/** @aiPurpose Assemble bounded referral recovery and the three independent Promotion maintenance callbacks. */
import "server-only";
import { env } from "cloudflare:workers";
import { createDatabaseClient } from "@xsaas/saas-cloudflare/database/index.ts";
import { createTrustedPaymentReader, syncBuyerHistory, type TrustedPaymentReader } from "@xsaas/saas-server/modules/billing/commerce/index.ts";
import { createReferralPaymentRecovery } from "@xsaas/saas-server/modules/promotion/referral-payments/index.ts";
import { createPromotionReferralPaymentRepo, createD1ReferralPaymentRecoveryRepo } from "@xsaas/saas-server/modules/promotion/repository/index.ts";
import { createApplicationPromotionClaims, createApplicationPromotionOnboarding } from "./index";
import { createApplicationPromotionRewards } from "./billing";
import { createApplicationBillingRuntime } from "../billing/index";
import { requireApplicationBilling } from "../billing/application";

export function createApplicationReferralPaymentRecovery({ database = env.D1_DB, now = Date.now }: { database?: D1Database; now?: () => number } = {}) {
  const db = createDatabaseClient({ session: database.withSession("first-primary") });
  let payments: TrustedPaymentReader | undefined;
  return createReferralPaymentRecovery({ repo: createPromotionReferralPaymentRepo({ database: db.$client }), recovery: createD1ReferralPaymentRecoveryRepo({ database: db.$client }),
    claims: createApplicationPromotionClaims({ database, db, now }), rewards: createApplicationPromotionRewards({ database, db, now }),
    onboarding: createApplicationPromotionOnboarding({ db, database, now }), now,
    payments: { listPayments: (input) => getPayments().listPayments(input),
      getPaymentEvidence: (input) => getPayments().getPaymentEvidence(input) },
    async syncHistory({ buyerId, now: instant, restart }) {
      const selection = requireApplicationBilling();
      const stripe = await selection.getProvider();
      const config = selection.getProviderConfiguration();
      const account = await stripe.accounts.retrieve(null);
      if (!config.scopeValid || (config.accountId && config.accountId !== account.id)) {
        throw new Error("payment_history_provider_scope_mismatch");
      }
      return syncBuyerHistory({ buyerId, restart, stripe, scope: { provider: "stripe", accountId: account.id, mode: config.mode },
        runtime: createApplicationBillingRuntime({ db, now: instant }) });
    },
  });

  function getPayments(): TrustedPaymentReader {
    payments ??= createTrustedPaymentReader({ runtime: createApplicationBillingRuntime({ db, now: now() }) });
    return payments;
  }
}

/** @aiPurpose Preserve the original cron instant independently of task ordering or delay. */
export function createApplicationPromotionMaintenance({ now, database = env.D1_DB }: { now: Date; database?: D1Database }) {
  const clock = () => now.getTime();
  return {
    recoverOnboarding: () => createApplicationPromotionOnboarding({ database, db: createDatabaseClient({ session: database.withSession("first-primary") }), now: clock }).recover({ now: clock() }),
    recoverRewards: () => createApplicationPromotionRewards({ database, now: clock }).recover(),
    recoverReferralPayments: () => createApplicationReferralPaymentRecovery({ database, now: clock }).recover({ now: clock() }),
  };
}
