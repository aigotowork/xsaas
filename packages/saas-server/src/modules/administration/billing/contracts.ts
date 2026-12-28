/** @aiPurpose Live-staff package, asset and recovery capabilities, separate from customer authority. */
import type { BillingTarget } from "@xsaas/saas-server/modules/billing/index.ts";
import type { GrantPreview, GrantResult, RevokeResult, Fulfillment, FulfillmentPage } from "@xsaas/saas-server/modules/billing/fulfillment/contracts.ts";
import type { BillingPage, BalanceSummary, BucketRecord, UsageOperation, LedgerEntry, BillingEvent, GrantRecord } from "@xsaas/saas-server/modules/billing/ledger/contracts.ts";
import type { BillingGrantInput, BillingAdjustmentInput, BillingRevokeInput, BillingRetryInput, BillingAdminHistoryInput } from "@xsaas/saas-server/modules/billing/schemas/billing-admin.schema.ts";

export type AdminBillingHistory =
  | ({ view: "balances"; items: BalanceSummary[]; nextCursor: null })
  | ({ view: "buckets" } & BillingPage<BucketRecord>)
  | ({ view: "operations" } & BillingPage<UsageOperation>)
  | ({ view: "ledger" } & BillingPage<LedgerEntry>)
  | ({ view: "events" } & BillingPage<BillingEvent>)
  | ({ view: "fulfillments" } & FulfillmentPage)
  | ({ view: "grants" } & BillingPage<GrantRecord>);

export interface BillingAdministration {
  previewGrant(input: BillingGrantInput): Promise<GrantPreview>;
  grantPackage(input: BillingGrantInput): Promise<GrantResult>;
  adjustCredits(input: BillingAdjustmentInput): Promise<{ amount: number; requestKey: string }>;
  revokeGrant(input: BillingRevokeInput): Promise<RevokeResult>;
  retryFulfillment(input: BillingRetryInput): Promise<Fulfillment>;
  getFulfillment(input: { workspaceId: string; fulfillmentId: string }): Promise<Fulfillment | null>;
  getOperation(input: { target: BillingTarget; operationId: string }): Promise<UsageOperation | null>;
  getHistory(input: { workspaceId: string; input: BillingAdminHistoryInput }): Promise<AdminBillingHistory>;
}
