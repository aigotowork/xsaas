/** @aiPurpose Adapt Billing's explicit runtime and asset reads to Promotion's native consumer ports. */
import "server-only";
import { createDatabaseClient } from "@xsaas/saas-cloudflare/database/index.ts";
import { env } from "cloudflare:workers";
import { createPromotionRewardsService } from "@xsaas/saas-server/modules/promotion/rewards/index.ts";
import { grantFromSource, holdFromSource, revokeFromSource, reverseFromSource } from "@xsaas/saas-server/modules/billing/fulfillment/index.ts";
import type { PromotionRewardBilling } from "@xsaas/saas-server/modules/promotion/rewards/index.ts";
import { createBillingSourceAssetRepo } from "@xsaas/saas-server/modules/billing/repository/index.ts";
import { createD1PromotionRewardsRepo } from "@xsaas/saas-server/modules/promotion/repository/index.ts";
import { createApplicationPromotionRewardAssets } from "./assets";
import { createApplicationBillingRuntime } from "../billing/index";

export function createApplicationPromotionRewards({ database = env.D1_DB, db = createDatabaseClient({ session: database.withSession("first-primary") }), now = Date.now, billing }: {
  database?: D1Database; db?: ReturnType<typeof createDatabaseClient>; now?: () => number; billing?: PromotionRewardBilling;
} = {}) {
  const runtime = () => createApplicationBillingRuntime({ db, now: now() });
  return createPromotionRewardsService({ repo: createD1PromotionRewardsRepo({ database: db.$client }), now,
    billing: billing ?? {
      grant: (input) => grantFromSource({ ...input, runtime: runtime() }),
      hold: (input) => holdFromSource({ ...input, runtime: runtime() }),
      revoke: (input) => revokeFromSource({ ...input, runtime: runtime() }),
      reverse: (input) => reverseFromSource({ ...input, runtime: runtime() }),
    },
    assets: createApplicationPromotionRewardAssets({ repo: createBillingSourceAssetRepo({ db }), runtime }),
  });
}
