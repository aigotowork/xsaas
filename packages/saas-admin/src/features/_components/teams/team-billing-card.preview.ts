/** @aiPurpose Supply typed risk reads to the real browser billing card without initializing Stripe or D1. */
import { fn } from "storybook/test";
import { getPlan } from "@xsaas/app/config/constants/plans.ts";
import type { browserActionClient as NativeBrowserClient } from "@xsaas/app/generated/browser/client.ts";
import type { TeamBillingRisk } from "@xsaas/saas-server/modules/administration/team-billing-admin/index.ts";
import { sceneTeam } from "../scenarios/admin-data.fixture.ts";

const plan = getPlan(sceneTeam.planId);

export const billingCardRisk: TeamBillingRisk = {
  teamId: sceneTeam.id,
  teamName: sceneTeam.name,
  teamSlug: sceneTeam.slug,
  planId: sceneTeam.planId,
  plan,
  interval: plan.interval,
  subscriptionStatus: "past_due",
  stripeSubscriptionId: "sub_billing_card_preview",
  memberCount: sceneTeam.memberCount,
  openInvoices: { count: 2, totalAmount: 12500, currency: plan.currency },
};

/** @aiPurpose Isolate the native risk read while retaining generated input and cancellation types. @aiUsage Inject only into TeamBillingCard through the exact Storybook effect resolver. */
export const browserActionClient = { getAdminTeamBillingRisk: fn<typeof NativeBrowserClient.getAdminTeamBillingRisk>() };

/** @aiPurpose Refuse unconfigured reads between risk scenes. @aiUsage Configure the risk projection after the story reset. */
export function resetTeamBillingCardPreview() {
  browserActionClient.getAdminTeamBillingRisk.mockReset().mockRejectedValue(new Error("Unconfigured billing-card risk"));
}
