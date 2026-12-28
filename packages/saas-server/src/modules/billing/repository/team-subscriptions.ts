/** @aiPurpose Read local team subscription facts from an injected D1 session. */
import "server-only";
import type { getDB } from "@xsaas/saas-cloudflare/database/index.ts";
import type { TeamBillingRepo } from "./contracts";

/** @aiPurpose Create the team subscription Repo for the current staff operation. @aiUsage The caller performs the staff guard before constructing it. */
export function createTeamBillingRepo({ db }: { db: ReturnType<typeof getDB> }): TeamBillingRepo {
  return {
    async findRiskTeam({ teamId }) {
      const team = await db.query.teamTable.findFirst({
        where: { id: teamId },
        columns: {
          id: true, name: true, slug: true, subscriptionPlanId: true,
          subscriptionInterval: true, subscriptionStatus: true,
          stripeCustomerId: true, stripeSubscriptionId: true,
        },
        with: { memberships: { columns: { id: true } } },
      });
      if (!team) {
        return undefined;
      }
      const { memberships, ...record } = team;
      return { ...record, memberCount: memberships.length };
    },
    async findSubscriptionId({ teamId }) {
      return (await db.query.teamTable.findFirst({
        where: { id: teamId },
        columns: { stripeSubscriptionId: true },
      }))?.stripeSubscriptionId;
    },
  };
}
