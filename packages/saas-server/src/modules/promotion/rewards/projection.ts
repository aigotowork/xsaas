/** @aiPurpose Derive reward delivery and actual asset display states without recreating expiry or reversal rules. */
import type { Fulfillment } from "@xsaas/saas-server/modules/billing/fulfillment/index.ts";
import { grantStatus } from "@xsaas/saas-server/modules/billing/entitlements/selector.ts";
import type { PromotionReward } from "../contracts";
import type { PromotionRewardSummary } from "./contracts";

/** @aiPurpose Project a Billing result onto its durable Promotion delivery state. @aiUsage An empty result is blocked; scheduled grants remain pending. */
export function rewardDeliveryState(fulfillments: Fulfillment[]): PromotionReward["status"] {
  if (fulfillments.length === 0 || fulfillments.some((item) => item.status === "blocked")) {
    return "blocked";
  }
  if (fulfillments.every((item) => item.status === "canceled")) {
    return "canceled";
  }
  return fulfillments.every((item) => item.status === "succeeded") ? "succeeded" : "pending";
}

/** @aiPurpose Derive aggregate display from actual original-source Billing grants and buckets. @aiUsage Never infer active credits from a null Reward expiry; provide source-scoped assets and the trusted clock. */
export function rewardAssetState({ status, assets, now }: {
  status: PromotionReward["status"];
  assets: RewardAsset[];
  now: number;
}): Pick<PromotionRewardSummary, "displayState" | "assetExpiresAt"> {
  const assetExpiresAt = assets.length > 0 && assets.every((asset) => asset.expiresAt !== null)
    ? Math.max(...assets.map((asset) => asset.expiresAt!)) : null;
  const base = { assetExpiresAt };
  if (assets.length === 0) {
    return { ...base, displayState: status === "canceled" ? "canceled" : status === "blocked" ? "blocked" : "pending" };
  }
  const states = assets.map((asset) => ({ asset, status: grantStatus({ grant: asset, now }) }));
  if (states.every(({ asset, status: state }) => state === "revoked" || asset.reversed >= asset.amount)) {
    return { ...base, displayState: "reversed" };
  }
  if (states.some(({ asset, status: state }) => asset.reversed > 0 || state === "revoked")) {
    return { ...base, displayState: "partially_reversed" };
  }
  if (states.every(({ status: state }) => state === "expired")) {
    return { ...base, displayState: "expired" };
  }
  return { ...base, displayState: states.some(({ status: state }) => state === "active") ? "credited" : "pending" };
}

/** @aiPurpose Carry only native source grant facts needed for customer display. @aiUsage A missing bucket has reversed zero; grant revokedAt remains authoritative for non-credit assets. */
export interface RewardAsset {
  amount: number;
  startsAt: number;
  expiresAt: number | null;
  revokedAt: number | null;
  reversed: number;
}
