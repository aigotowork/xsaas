import { publicOperation } from "@xsaas/saas-server/contracts/public-operation.ts";
import { z } from "@xsaas/saas-server/contracts/validation.ts";
import { API_TAGS } from "@xsaas/saas-server/contracts/openapi-metadata.ts";
import { teamBillingSchema } from "@xsaas/saas-server/modules/api/schemas/teams.schema.ts";
import { teamIdParamSchema } from "@xsaas/saas-server/modules/api/schemas/common.schema.ts";
export const billingContract = {
  getTeamBilling: publicOperation({
    serverAction: "billing",
    sessionAuth: "verified",
    operationId: "getTeamBilling",
    tags: [API_TAGS.billing],
    summary: "Get a team's subscription",
    description: "Read-only summary of a team's plan, subscription status, billing interval, add-on units, " +
      "and renewal date. Requires the `access_billing` permission. Use startBillingCheckout for " +
      "offered catalog purchases; legacy plan changes remain in the app.",
    scope: "billing:read",
    audience: "team",
    method: "GET",
    path: "/teams/{teamId}/billing",
    successStatus: 200,
    successDescription: "The team's subscription.",
    input: z.object({ params: teamIdParamSchema }),
    output: teamBillingSchema,
  })
};
