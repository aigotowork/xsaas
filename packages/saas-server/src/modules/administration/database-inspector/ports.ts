/** @aiPurpose Explicit operational readers, diagnostic execution and trusted run clocks. */
import type { Locale } from "@xsaas/app/config/i18n/config.ts";
import type { DatabaseInspectorRepo } from "@xsaas/saas-server/modules/diagnostics/repository/index.ts";
import type { DatabaseExecutionClock } from "./model";
import type { z } from "@xsaas/saas-server/contracts/validation.ts";
import type { billingBalancesInput, billingFulfillmentsInput } from "@xsaas/saas-server/modules/diagnostics/schemas/query-inputs/billing.ts";
import type { featureChangesInput } from "@xsaas/saas-server/modules/diagnostics/schemas/query-inputs/features.ts";
export type { DatabaseScenarioParameters, DatabaseObservation, DatabaseExecutionClock } from "./model";
import type { DatabaseScenarioResult } from "./contracts";

export interface DatabaseInspectorDependencies {
  repo: DatabaseInspectorRepo;
  domains: DatabaseDomainReads;
  clock: DatabaseExecutionClock;
  translate(input: { locale: Locale }): Promise<(key: string) => Promise<string>>;
}

/** @aiPurpose Retain original domain projection semantics for uninstrumented reads. @aiUsage Delegate once to the owning read services; unavailable metrics are never filled with zero. */
export interface DatabaseDomainReads {
  balances(input: z.output<typeof billingBalancesInput.parameters>): Promise<Pick<DatabaseScenarioResult, "rows" | "queries" | "truncated">>;
  fulfillments(input: z.output<typeof billingFulfillmentsInput.parameters>): Promise<Pick<DatabaseScenarioResult, "rows" | "queries" | "truncated">>;
  featureChanges(input: z.output<typeof featureChangesInput.parameters>): Promise<Pick<DatabaseScenarioResult, "rows" | "queries" | "truncated">>;
}

/** @aiPurpose Consume native Billing reads without acquiring its runtime in inspection policy. @aiUsage The application supplies the original target and read clock; these operations never recover or mutate grants. */
export interface BillingScenarioReader {
  getBalanceSummary: import("@xsaas/saas-server/modules/billing/ledger/index.ts").BillingLedger["getBalanceSummary"];
  listFulfillments(input: z.output<typeof billingFulfillmentsInput.parameters>): ReturnType<typeof import("@xsaas/saas-server/modules/billing/fulfillment/index.ts").listFulfillments>;
}
