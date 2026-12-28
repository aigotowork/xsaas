/** @aiPurpose Declare authorized workspace browser projections using existing domain-owned values. */
import type { Workspace } from "@xsaas/saas-server/modules/workspaces/index.ts";
import type { WorkspaceKind } from "@xsaas/app/config/constants/workspaces.ts";
import type { TeamSubscriptionView } from "@xsaas/saas-server/modules/billing/subscriptions/contracts.ts";
import type { ProductDefinition } from "@xsaas/saas-server/modules/billing/catalog/index.ts";
import type { ProductReadiness } from "@xsaas/saas-server/modules/billing/commerce/index.ts";
import type { PublicApiKeySummary, ApiKeyFeatureAvailability } from "@xsaas/saas-server/modules/api-keys/index.ts";
import type { TeamMemberManagementData } from "./model/index";

export interface TeamManagementView extends TeamMemberManagementData {
  team: Workspace;
}

export interface WorkspaceBillingView {
  team: Pick<Workspace, "id" | "name" | "slug" | "stripeCustomerId" | "personalOwnerId"> & { kind: WorkspaceKind };
  canManage: boolean;
  subscription: TeamSubscriptionView | null;
  trialEligible: boolean;
  billingEnabled: boolean;
}

export interface BillingCatalogOffers {
  offers: { product: ProductDefinition; readiness: ProductReadiness }[];
}

export interface TeamApiKeysView {
  apiKeys: PublicApiKeySummary[];
  featureState: ApiKeyFeatureAvailability;
}

/** @aiPurpose Provide the same workspace data to cookie HTTP and framework consumers. @aiUsage Caller identity comes from live service guards; a disabled billing configuration skips subscription/trial work, and disabled key issuance preserves recovery reads. */
export interface WorkspaceReads {
  getTeamManagementView(input: { teamId: string }): Promise<TeamManagementView>;
  getWorkspaceBillingView(input: { teamId: string }): Promise<WorkspaceBillingView>;
  getBillingCatalogOffers(input: { teamId: string }): Promise<BillingCatalogOffers>;
  getTeamApiKeys(input: { teamId: string }): Promise<TeamApiKeysView>;
}
