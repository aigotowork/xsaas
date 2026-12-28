/** @aiPurpose Verify source assets determine display while delivery retains its independent durable state. */
import { describe, expect, test } from "vitest";
import type { Fulfillment } from "@xsaas/saas-server/modules/billing/fulfillment/index.ts";
import { rewardAssetState, rewardDeliveryState, type RewardAsset } from "./projection";

const NOW = Date.UTC(2028, 2, 3);
const ASSET: RewardAsset = { amount: 20, startsAt: NOW - 100, expiresAt: NOW + 100, revokedAt: null, reversed: 0 };

describe("promotion delivery and asset projections", () => {
  test("delivery waits for every actual effect and does not accept an empty plan", () => {
    expect(rewardDeliveryState([])).toBe("blocked");
    expect(rewardDeliveryState([fulfillment("succeeded"), fulfillment("scheduled")])).toBe("pending");
    expect(rewardDeliveryState([fulfillment("succeeded"), fulfillment("blocked")])).toBe("blocked");
    expect(rewardDeliveryState([fulfillment("succeeded")])).toBe("succeeded");
    expect(rewardDeliveryState([fulfillment("canceled")])).toBe("canceled");
  });

  test.each([
    { status: "scheduled", expected: "pending" },
    { status: "pending", expected: "pending" },
    { status: "processing", expected: "pending" },
    { status: "retry_wait", expected: "pending" },
    { status: "blocked", expected: "blocked" },
    { status: "succeeded", expected: "succeeded" },
    { status: "canceled", expected: "pending" },
  ] as const)("one succeeded effect plus $status retains the whole recipe's $expected meaning", ({ status, expected }) => {
    expect(rewardDeliveryState([fulfillment("succeeded"), fulfillment(status)])).toBe(expected);
  });

  test("Catalog credit expiry remains authoritative even when Reward expiry is absent", () => {
    expect(project([{ ...ASSET, expiresAt: NOW }])).toEqual({ displayState: "expired", assetExpiresAt: NOW });
    expect(project([ASSET])).toEqual({ displayState: "credited", assetExpiresAt: NOW + 100 });
    expect(project([{ ...ASSET, expiresAt: null }])).toEqual({ displayState: "credited", assetExpiresAt: null });
  });

  test("source-specific partial and full reversal survive duplicate observation", () => {
    expect(project([{ ...ASSET, reversed: 4 }]).displayState).toBe("partially_reversed");
    expect(project([{ ...ASSET, reversed: 20 }]).displayState).toBe("reversed");
    expect(project([{ ...ASSET, revokedAt: NOW }]).displayState).toBe("reversed");
    expect(project([ASSET, { ...ASSET, revokedAt: NOW }]).displayState).toBe("partially_reversed");
  });

  test("unissued future and canceled decisions do not claim any credited asset", () => {
    expect(project([{ ...ASSET, startsAt: NOW + 1 }]).displayState).toBe("pending");
    expect(project([{ ...ASSET, expiresAt: NOW }, { ...ASSET, startsAt: NOW + 1 }]).displayState).toBe("pending");
    expect(project([]).displayState).toBe("pending");
    expect(rewardAssetState({ status: "canceled", assets: [], now: NOW }).displayState).toBe("canceled");
    expect(rewardAssetState({ status: "blocked", assets: [], now: NOW }).displayState).toBe("blocked");
  });

  test.each(["pending", "processing", "blocked", "succeeded", "canceled"] as const)("actual issued assets remain visible when delivery is %s", (status) => {
    expect(rewardAssetState({ status, assets: [{ ...ASSET, startsAt: NOW }], now: NOW }))
      .toEqual({ displayState: "credited", assetExpiresAt: NOW + 100 });
  });

  test("mixed asset windows use actual activity and retain the latest bounded expiry", () => {
    expect(project([{ ...ASSET, expiresAt: NOW }, ASSET, { ...ASSET, startsAt: NOW + 100, expiresAt: NOW + 200 }]))
      .toEqual({ displayState: "credited", assetExpiresAt: NOW + 200 });
    expect(project([ASSET, { ...ASSET, expiresAt: null }]))
      .toEqual({ displayState: "credited", assetExpiresAt: null });
  });
});

function project(assets: RewardAsset[]) {
  return rewardAssetState({ status: "succeeded", assets, now: NOW });
}

function fulfillment(status: Fulfillment["status"]): Fulfillment {
  return { id: "fulfillment", sourceId: "reward", workspaceId: "workspace", status, code: null, grantId: null, attempts: [], effect: {
    key: "effect", target: { workspaceId: "workspace" }, packageRef: { id: "reward-package", revision: 1 },
    effect: { id: "credits", kind: "credit_grant", wallet: { id: "credits", revision: 1 }, amount: 20,
      schedule: { kind: "payment_once" }, eligibility: "explicit_grant", expiry: { kind: "after_days", days: 2 } },
    quantity: 1, startsAt: NOW, expiresAt: NOW + 100, periodEnd: null, anchor: NOW,
    sourceId: "reward", sourceKind: "promotion", actorId: "system:promotion", reason: "promotion_reward",
  } };
}
