/** @aiPurpose Check fixed reward packages using Catalog's canonical effect and amount resolution. */
import "server-only";
import { selectSourceGrant } from "@xsaas/saas-server/modules/billing/fulfillment/selector.ts";
import type { CatalogRegistry } from "@xsaas/saas-server/modules/billing/catalog/registry.ts";
import type { PromotionRewardTerms } from "../contracts";

export function validateCampaignPackage({ reward, registry }: { reward: PromotionRewardTerms; registry: CatalogRegistry }): boolean {
  try {
    return selectSourceGrant({ registry, input: {
      source: { kind: "promotion", rewardId: "campaign-validation" },
      target: { workspaceId: "campaign-validation" }, packageRef: reward.packageRef, quantity: reward.quantity,
      startsAt: 0, expiresAt: reward.validitySeconds === undefined ? null : reward.validitySeconds * 1000,
    } }).length > 0;
  } catch {
    return false;
  }
}
