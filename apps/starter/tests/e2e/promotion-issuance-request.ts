/** @aiPurpose Identify only the native issuance RPC and decode its canonical command. */
import { StandardRPCJsonSerializer, StandardRPCSerializer } from "@orpc/client/standard";
import { BROWSER_RPC_BASE_PATH } from "@xsaas/saas-server/contracts/browser-http.ts";
import { browserRpcSerialization } from "@xsaas/saas-server/contracts/browser-rpc-serialization.ts";
import { adminPromotionsBrowserContract } from "@xsaas/saas-server/contracts/browser/admin-promotions.ts";
import { adminPromotionCodeBatchCreateSchema } from "@xsaas/saas-server/modules/promotion/schemas/promotion-admin.ts";

const issuance = adminPromotionsBrowserContract.createPromotionCodeBatch["~orpc"];
const codec = new StandardRPCSerializer(new StandardRPCJsonSerializer(browserRpcSerialization));

/** @aiPurpose Derive the exact issuance endpoint from its native operation identity. @aiUsage Supply the current Host origin. */
export function promotionIssuanceRpcUrl(origin: string): string {
  if (!issuance.route.operationId) {
    throw new Error("promotion_issuance_operation_id_missing");
  }
  return new URL(`${BROWSER_RPC_BASE_PATH}/${issuance.route.operationId}`, origin).href;
}

/** @aiPurpose Keep other operations and non-page fetches out of issuance fault and mutation counters. @aiUsage Count matching submissions before attempting command decoding. */
export function isPromotionIssuanceRequest({ method, url, origin, resourceType, isMainFrame }: {
  method: string; url: string; origin: string; resourceType: string; isMainFrame: boolean;
}): boolean {
  return method === "POST" && resourceType === "fetch" && isMainFrame && url === promotionIssuanceRpcUrl(origin);
}

/** @aiPurpose Decode the native RPC envelope and validate one complete strict issuance command. @aiUsage Stored commands validate directly against the canonical schema; they are not wire envelopes. */
export function promotionIssuanceArgument(body: unknown) {
  try {
    const parsed = adminPromotionCodeBatchCreateSchema.safeParse(codec.deserialize(body));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}
