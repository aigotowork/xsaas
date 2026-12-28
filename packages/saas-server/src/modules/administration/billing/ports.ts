/** @aiPurpose Staff authority and workspace identity supplied by the application, separate from customer Billing. */
import type { BillingAdapters, CommerceRuntime } from "@xsaas/saas-server/modules/billing/index.ts";
import type { CatalogContentRegistry } from "@xsaas/saas-server/modules/billing/catalog-content/contracts.ts";

export interface AdminBillingDependencies {
  runtime: CommerceRuntime;
  adapters: BillingAdapters;
  content: CatalogContentRegistry;
  requireAdmin(): Promise<{ actorId: string }>;
  getWorkspace(input: { workspaceId: string }): Promise<{ id: string; name: string; slug: string }>;
}
