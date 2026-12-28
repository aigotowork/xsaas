/** @aiPurpose Adapt native Billing source assets and its canonical recipient predicate for Promotion. */
import "server-only";
import type { BillingSourceAssetRepo } from "@xsaas/saas-server/modules/billing/repository/index.ts";
import { isPromotionRecipientReady } from "@xsaas/saas-server/modules/billing/fulfillment/eligibility.ts";
import type { CommerceRuntime } from "@xsaas/saas-server/modules/billing/commerce/runtime.ts";
import type { PromotionRewardAssets } from "@xsaas/saas-server/modules/promotion/rewards/index.ts";

export function createApplicationPromotionRewardAssets({ repo, runtime }: { repo: BillingSourceAssetRepo; runtime: () => CommerceRuntime }): PromotionRewardAssets {
  return {
    async recipientReady({ workspaceId, expectedUserId }) {
      return isPromotionRecipientReady({ target: { workspaceId }, expectedUserId, runtime: runtime() });
    },
    async read({ rewardIds }) {
      const rows = await repo.listPromotionSourceAssets({ rewardIds });
      return rows.map(({ sourceId, amount, startsAt, expiresAt, revokedAt, reversed }) => ({ sourceId, amount, startsAt, expiresAt, revokedAt, reversed }));
    },
  };
}
