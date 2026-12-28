/** @aiPurpose Pin the issuance fixture to the exact native RPC and full canonical command. */
import { StandardRPCJsonSerializer, StandardRPCSerializer } from "@orpc/client/standard";
import { expect, test } from "vitest";
import { isPromotionIssuanceRequest, promotionIssuanceArgument, promotionIssuanceRpcUrl } from "@xsaas/app/tests/e2e/promotion-issuance-request.ts";
import { BROWSER_RPC_BASE_PATH } from "@xsaas/saas-server/contracts/browser-http.ts";
import { browserRpcSerialization } from "@xsaas/saas-server/contracts/browser-rpc-serialization.ts";
import { adminPromotionsBrowserContract } from "@xsaas/saas-server/contracts/browser/admin-promotions.ts";
import { adminPromotionCodeBatchCreateSchema } from "@xsaas/saas-server/modules/promotion/schemas/promotion-admin.ts";

const origin = "https://promotion.example.test";
const pathname = "/en/admin/promotions";
const codec = new StandardRPCSerializer(new StandardRPCJsonSerializer(browserRpcSerialization));
const url = promotionIssuanceRpcUrl(origin);
const metadata = { method: "POST", url, origin, resourceType: "fetch", isMainFrame: true };
const command = { requestKey: "Original-Key ", campaignId: "campaign", ruleKey: "redeem", label: "Original", count: 100,
  batchMaximumClaims: 100, maximumClaims: 1, maximumUserClaims: 1, startsAt: 1000, endsAt: 2000 };

test("only the exact canonical RPC on the owning origin and main-frame fetch counts as an issuance", () => {
  const operationId = adminPromotionsBrowserContract.createPromotionCodeBatch["~orpc"].route.operationId;
  const listOperationId = adminPromotionsBrowserContract.listPromotionCodeBatches["~orpc"].route.operationId;
  expect(url).toBe(new URL(`${BROWSER_RPC_BASE_PATH}/${operationId}`, origin).href);
  expect(isPromotionIssuanceRequest(metadata)).toBe(true);
  for (const input of [
    { ...metadata, method: "GET" }, { ...metadata, method: "PUT" }, { ...metadata, method: "post" },
    { ...metadata, url: origin + "/other" }, { ...metadata, url: origin + pathname },
    { ...metadata, url: new URL(new URL(url).pathname, "https://foreign.example.test").href },
    { ...metadata, origin: "https://foreign.example.test" },
    { ...metadata, url: new URL(`${BROWSER_RPC_BASE_PATH}/${listOperationId}`, origin).href },
    { ...metadata, url: url + "Suffix" }, { ...metadata, url: url + "/" },
    { ...metadata, url: url + "?extra=1" }, { ...metadata, url: url + "#fragment" },
    { ...metadata, resourceType: "xhr" }, { ...metadata, resourceType: "document" },
    { ...metadata, isMainFrame: false }, { ...metadata, url: "invalid-url" },
  ]) {
    expect(isPromotionIssuanceRequest(input)).toBe(false);
  }
});

test("unencoded commands and legacy argument tuples cannot stand in for native RPC wire", () => {
  for (const input of [command, [], [command], [command, command], {}, null, undefined, "invalid-body"]) {
    expect(promotionIssuanceArgument(input)).toBeNull();
  }
});

test("only one complete strict direct command is accepted; key case and original dates survive", () => {
  const wire: unknown = JSON.parse(JSON.stringify(codec.serialize(command)));
  expect(promotionIssuanceArgument(wire)).toEqual(command);
  expect(adminPromotionCodeBatchCreateSchema.parse(command)).toEqual(command);
  for (const input of [[], [command], [command, command], { ...command, actorUserId: "foreign" }, { ...command, now: 1000 },
    { ...command, requestKey: undefined }, { ...command, requestKey: "x".repeat(129) }, { ...command, endsAt: 1000 }]) {
    expect(adminPromotionCodeBatchCreateSchema.safeParse(input).success).toBe(false);
    expect(promotionIssuanceArgument(codec.serialize(input))).toBeNull();
  }
  const changed = { ...command, requestKey: command.requestKey.toLowerCase(), endsAt: 2001 };
  expect(promotionIssuanceArgument(codec.serialize(changed))).toEqual(changed);
  expect(promotionIssuanceArgument(codec.serialize(changed))).not.toEqual(command);
  expect(adminPromotionCodeBatchCreateSchema.parse(changed)).toEqual(changed);
  expect(adminPromotionCodeBatchCreateSchema.parse(changed)).not.toEqual(command);
});
