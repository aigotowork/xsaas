/** @aiPurpose Compose live staff Promotion access with lazy provider and reward capabilities. */
import "server-only";
import { getDB } from "@xsaas/saas-cloudflare/database/index.ts";
import { getOperationActorId, type OperationContext } from "@xsaas/saas-server/runtime/operation/operation.ts";
import { createPromotionAdminService, type PromotionAdministration } from "@xsaas/saas-server/modules/administration/promotion/index.ts";
import { createD1DiscountResourcesRepo } from "@xsaas/saas-server/modules/promotion/repository/index.ts";
import { createApplicationAdminIdentity } from "../identity/admin-identity";
import { createApplicationPromotionCampaigns, createApplicationPromotionCodes } from "./index";
import { createApplicationPromotionRewards } from "./billing";
import { createApplicationDiscountResourcesService, readApplicationDiscountResourcesContext } from "./discounts";

function createApplicationPromotionAdministration({ actorId }: { actorId: string }) {
  const db = getDB();
  return createPromotionAdminService({ actorId, identity: createApplicationAdminIdentity(),
    campaigns: createApplicationPromotionCampaigns({ db }),
    rewards: () => createApplicationPromotionRewards({ db }),
    codes: () => createApplicationPromotionCodes({ db }),
    resources: () => createApplicationDiscountResourcesService({ database: db.$client }),
    resourceStore: () => createD1DiscountResourcesRepo({ database: db.$client }),
    resourceContext: (input) => readApplicationDiscountResourcesContext({ ...input, database: db.$client }),
  });
}

/** @aiPurpose Bind the admitted staff actor to Promotion. @aiUsage Invoke after bearer or cookie live-admin admission with that invocation's operation. */
export async function createPromotionAdminOperationContext({ operation }: { operation: OperationContext }): Promise<{ promotion: PromotionAdministration }> {
  const actorId = await getOperationActorId({ operation });
  return { promotion: createApplicationPromotionAdministration({ actorId }) };
}
