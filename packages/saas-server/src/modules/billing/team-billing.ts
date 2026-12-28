/** @aiPurpose Read the authorized local subscription mirror without provider I/O. */
import "server-only";
import { toNullableIsoString } from "@xsaas/saas-server/runtime/utils/formatting/iso-timestamp.ts";
import type { BillingTeamReader, BillingTeamSummary } from "./contracts";
import type { BillingTeamDependencies } from "./ports";

export function createBillingTeamReader({ authorize, readSubscription }: BillingTeamDependencies): BillingTeamReader {
  return {
    async getSummary({ teamId }): Promise<BillingTeamSummary> {
      await authorize({ teamId });
      const subscription = await readSubscription({ teamId });
      return {
        planId: subscription.planId, planName: subscription.plan.name,
        status: subscription.status, interval: subscription.interval, addons: subscription.addons,
        planExpiresAt: toNullableIsoString(subscription.planExpiresAt),
        cancelAtPeriodEnd: subscription.cancelAtPeriodEnd, needsPaymentAction: subscription.needsPaymentAction,
      };
    },
  };
}
