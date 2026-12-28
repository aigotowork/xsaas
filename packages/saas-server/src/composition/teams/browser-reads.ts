/** @aiPurpose Assemble authorized workspace browser views from their existing native service owners. */
import "server-only";
import type { OperationContext } from "@xsaas/saas-server/runtime/operation/operation.ts";
import { ActionError } from "@xsaas/saas-server/contracts/action-error.ts";
import { getDB } from "@xsaas/saas-cloudflare/database/index.ts";
import { createTeamRepo } from "@xsaas/saas-server/modules/teams/repository/index.ts";
import { TEAM_PERMISSIONS } from "@xsaas/saas-server/modules/teams/policy/team-roles.ts";
import { getWorkspaceKind } from "@xsaas/saas-server/modules/workspaces/policy/index.ts";
import { hasTeamPermission, requireTeamPermission } from "@xsaas/saas-server/composition/teams/authority.ts";
import { isApplicationBillingEnabled } from "../billing/application";
import { getTeamSubscription, isTrialEligible } from "../billing/subscriptions";
import { createApplicationBillingRuntime } from "../billing/index";
import { getReadiness } from "@xsaas/saas-server/modules/billing/commerce/index.ts";
import { mapInBatches } from "@xsaas/saas-server/runtime/utils/async/map-in-batches.ts";
import { createApplicationApiKeyService } from "../identity/index";
import { getApplicationApiKeyFeatureAvailability } from "../identity/api-key-availability";
import type { WorkspaceReads } from "@xsaas/saas-server/modules/teams/index.ts";
import { createApplicationTeamService } from "./index";

const OFFER_READINESS_BATCH_SIZE = 8;

/** @aiPurpose Provide service-only reads for the workspace SPA without importing framework pages. @aiUsage Register as a withOperation context provider after cookie admission; each method retains live object authorization and native failure semantics. */
export function createApplicationWorkspaceReads({ operation }: { operation: Pick<OperationContext, "authorize"> }): WorkspaceReads {
  return { getTeamManagementView, getWorkspaceBillingView, getBillingCatalogOffers, getTeamApiKeys };

  async function getTeamManagementView({ teamId }: { teamId: string }) {
    await operation.authorize();
    const management = await createApplicationTeamService().getTeamMemberManagementData(teamId);
    const team = await createTeamRepo({ db: getDB() }).getTeam(teamId);
    if (!team) {
      throw new ActionError("NOT_FOUND", { key: "Client.Dashboard.Teams.teamNotFound" });
    }
    return { team, ...management };
  }

  async function getWorkspaceBillingView({ teamId }: { teamId: string }) {
    await operation.authorize();
    const actor = await requireTeamPermission(teamId, TEAM_PERMISSIONS.ACCESS_DASHBOARD);
    const team = await createTeamRepo({ db: getDB() }).getTeam(teamId);
    if (!team) {
      throw new ActionError("NOT_FOUND", { key: "Client.Dashboard.Teams.teamNotFound" });
    }
    const billingEnabled = isApplicationBillingEnabled();
    const [canManage, subscription, trialEligible] = await Promise.all([
      hasTeamPermission(teamId, TEAM_PERMISSIONS.ACCESS_BILLING),
      billingEnabled ? getTeamSubscription(teamId) : Promise.resolve(null),
      billingEnabled ? isTrialEligible({ teamId, userId: actor.userId }) : Promise.resolve(false),
    ]);
    return { team: { id: team.id, name: team.name, slug: team.slug, kind: getWorkspaceKind(team),
      stripeCustomerId: team.stripeCustomerId, personalOwnerId: team.personalOwnerId },
    canManage, subscription, trialEligible, billingEnabled };
  }

  async function getBillingCatalogOffers({ teamId }: { teamId: string }) {
    await operation.authorize();
    await requireTeamPermission(teamId, TEAM_PERMISSIONS.ACCESS_BILLING);
    const runtime = createApplicationBillingRuntime();
    let availability: ReturnType<typeof runtime.checkout.availability> | undefined;
    const scopedRuntime = { ...runtime, checkout: { ...runtime.checkout,
      availability: () => availability ??= runtime.checkout.availability() } };
    const offers = await mapInBatches({ items: runtime.registry.document.sales, batchSize: OFFER_READINESS_BATCH_SIZE,
      fn: async (sale) => ({ product: runtime.registry.getProduct(sale.product),
        readiness: await getReadiness({ productRef: sale.product, runtime: scopedRuntime }) }) });
    return { offers };
  }

  async function getTeamApiKeys({ teamId }: { teamId: string }) {
    await operation.authorize();
    const apiKeys = await createApplicationApiKeyService().listTeamApiKeys({ teamId });
    const featureState = await getApplicationApiKeyFeatureAvailability();
    return { apiKeys, featureState };
  }
}
