/** @aiPurpose Expose explicitly composed staff subscription billing and its impact contracts. */
export { createTeamBillingAdministration } from "./service";
export type { TeamBillingAdministration, TeamBillingRisk, TeamOpenInvoices, TeamSubscriptionCancellation, AdminCancelResult } from "./contracts";
export type { TeamBillingDependencies, TeamBillingProvider } from "./ports";
