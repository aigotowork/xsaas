import { adminOperation } from "@xsaas/saas-server/contracts/admin-operation.ts";
import { z } from "@xsaas/saas-server/contracts/validation.ts";
import { ADMIN_API_TAGS } from "@xsaas/saas-server/contracts/openapi-metadata.ts";
import { adminCancelTeamSubscriptionResultSchema, adminCancelTeamSubscriptionSchema, adminTeamIdParamSchema } from "@xsaas/saas-server/modules/api/schemas/admin.schema.ts";
export const adminTeamContract = {
  adminCancelTeamSubscription: adminOperation({
    operationId: "adminCancelTeamSubscription",
    serverAction: "admin-teams",
    tags: [ADMIN_API_TAGS.teams],
    summary: "Cancel a team's subscription",
    description: "Cancels the team's Stripe subscription immediately, as staff rather than as a member. " +
      "Every member drops to the free plan at once, even though the current period is paid " +
      "for, and no member is removed from the team. This never refunds anything: a refund is " +
      "issued by hand in Stripe. It bills any usage and pending prorations already owed, and " +
      "credits nothing for unused time. Stripe also stops collecting the customer's open " +
      "invoices automatically — that debt is not written off, but nothing chases it any more. " +
      "The Stripe customer, its invoice history, and its saved cards all stay, so the team can " +
      "subscribe again later. `reason` is recorded on Stripe as the cancellation comment. A " +
      "team with no subscription answers `cancelled: false` rather than failing.",
    scope: "admin:write",
    method: "DELETE",
    path: "/teams/{teamId}/subscription",
    successStatus: 200,
    successDescription: "Whether there was a subscription to cancel.",
    input: z.object({ params: adminTeamIdParamSchema, body: adminCancelTeamSubscriptionSchema }),
    output: adminCancelTeamSubscriptionResultSchema,
  })
};
