/** @aiPurpose Preserve staff cancellation and billing risk policy with explicitly supplied collaborators. */
import "server-only";
import { getPlan } from "@xsaas/app/config/constants/plans.ts";
import { ActionError } from "@xsaas/saas-server/contracts/action-error.ts";
import type { TeamBillingAdministration, TeamOpenInvoices } from "./contracts";
import type { TeamBillingDependencies, TeamBillingProvider } from "./ports";

const OPEN_INVOICE_QUERY_LIMIT = 100;

/** @aiPurpose Bind staff billing operations to the supplied store and provider. @aiUsage The caller authorizes staff access; keep the original subscription ID on queued cancellation retries. */
export function createTeamBillingAdministration<Subscription>({ repo, provider, reconcileSubscription, settleRecordedSubscription }: TeamBillingDependencies<Subscription>): TeamBillingAdministration {
  return {
    async getTeamBillingRisk({ teamId }) {
      const team = await repo.findRiskTeam({ teamId });
      if (!team) {
        throw new ActionError("NOT_FOUND", "Team not found");
      }
      const plan = getPlan(team.subscriptionPlanId);
      return {
        teamId: team.id,
        teamName: team.name,
        teamSlug: team.slug,
        planId: plan.id,
        plan,
        interval: team.subscriptionInterval ?? null,
        subscriptionStatus: team.subscriptionStatus ?? null,
        stripeSubscriptionId: team.stripeSubscriptionId ?? null,
        memberCount: team.memberCount,
        openInvoices: await readOpenInvoices({ provider, customerId: team.stripeCustomerId }),
      };
    },
    async cancelTeamSubscriptionAsAdmin({ teamId, reason, subscriptionId }) {
      const recordedId = subscriptionId ?? await repo.findSubscriptionId({ teamId });
      if (!recordedId) {
        return { cancelled: false };
      }
      const subscription = await provider.cancelSubscription({ subscriptionId: recordedId, reason });
      if (subscription === null) {
        await settleRecordedSubscription({ teamId, recordedSubscriptionId: recordedId });
      } else {
        await reconcileSubscription({ subscription });
      }
      return { cancelled: true };
    },
  };
}

async function readOpenInvoices<Subscription>({ provider, customerId }: { provider: TeamBillingProvider<Subscription>; customerId: string | null }): Promise<TeamOpenInvoices> {
  const empty: TeamOpenInvoices = { count: 0, totalAmount: 0, currency: null };
  if (!customerId) {
    return empty;
  }
  // The existing impact summary remains available when Stripe cannot provide its invoice warning.
  const invoices = await provider.listOpenInvoices({ customerId, limit: OPEN_INVOICE_QUERY_LIMIT }).catch((error: unknown) => {
    console.error("getTeamBillingRisk: open invoice lookup failed", error);
    return null;
  });
  if (!invoices?.length) {
    return empty;
  }
  return {
    count: invoices.length,
    totalAmount: invoices.reduce((total, invoice) => total + invoice.amountDue, 0),
    currency: invoices[0]?.currency ?? null,
  };
}
