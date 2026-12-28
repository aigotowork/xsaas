/** @aiPurpose Declare workspace identity and provisioning independently of persistence. */
import type { BillingInterval, TeamAddonQuantities } from "@xsaas/saas-server/modules/billing/subscriptions/model.ts";

export type WorkspaceMode = "personal" | "teams";
export type WorkspaceKind = "personal" | "shared";

/** @aiPurpose Describe a durable tenant for trusted server consumers. @aiUsage Never serialize this billing-bearing record to a team listing. */
export interface Workspace {
  id: string;
  createdAt: Date;
  updatedAt: Date;
  updateCounter: number | null;
  name: string;
  slug: string;
  personalOwnerId: string | null;
  description: string | null;
  avatarUrl: string | null;
  settings: string | null;
  billingEmail: string | null;
  subscriptionPlanId: string | null;
  planExpiresAt: Date | null;
  stripeCustomerId: string | null;
  stripeSubscriptionId: string | null;
  // Preserve unrecognized provider values; transition policy decides their meaning.
  subscriptionStatus: string | null;
  subscriptionInterval: BillingInterval | null;
  subscriptionAddonIds: TeamAddonQuantities | null;
  cancelAtPeriodEnd: number;
  trialUsedAt: Date | null;
}

export interface PersonalWorkspaceOwner {
  id: string;
  emailVerified: boolean | null;
  bannedAt: Date | null;
  firstName: string | null;
  lastName: string | null;
  email: string | null;
}
