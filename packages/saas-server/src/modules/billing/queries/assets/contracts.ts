/** @aiPurpose Customer lookup and exact-target current assets distinguish persisted and legacy sources. */
import type { BillingTarget, EntitlementDefinition } from "@xsaas/saas-server/modules/billing/catalog/contracts.ts";
import type { EntitlementSummary } from "@xsaas/saas-server/modules/billing/entitlements/contracts.ts";
import type { BalanceSummary, GrantRecord } from "@xsaas/saas-server/modules/billing/ledger/contracts.ts";
import type { BillingQueryPageInput } from "../contracts";

export interface AssetWorkspaceQueryInput {
  search?: string;
  kind?: "all" | "personal" | "shared";
  page?: BillingQueryPageInput;
}

export interface AssetWorkspace {
  id: string;
  name: string;
  slug: string;
  kind: "personal" | "shared";
  personalOwnerId: string | null;
  createdAt: number;
}

export interface CurrentAssets {
  target: BillingTarget;
  summary: EntitlementSummary;
  definitions: EntitlementDefinition[];
  balances: BalanceSummary[];
  /** Only durable grants are actionable. Virtual legacy grants have no persisted record. */
  persistedSources: GrantRecord[];
  evaluatedAt: number;
  resourcePresentation: "not_connected";
  recovery: "exact_target_on_read";
}
