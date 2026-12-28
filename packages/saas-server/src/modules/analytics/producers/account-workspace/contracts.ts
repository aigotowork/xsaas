import type { AnalyticsContexts, AnalyticsEvents } from "../../server/contracts";
import type { AnalyticsValue } from "../../contracts";
import type { AccountWorkspaceAttribution, AccountWorkspaceFact } from "./facts";

/** Success-only facts carry original IDs/time; attribution never comes from a machine request. */
export interface AccountWorkspaceAnalytics {
  recordFact(input: { fact: AccountWorkspaceFact; analytics?: AccountWorkspaceAttribution }): Promise<void>;
  recordLogin(input: { analytics?: AccountWorkspaceAttribution; method: AnalyticsValue<"method">; userId: string }): Promise<void>;
  bindAuthentication(input: { analytics?: AccountWorkspaceAttribution; userId: string }): Promise<AccountWorkspaceAttribution | undefined>;
}

export interface AccountWorkspaceAnalyticsDependencies {
  events: AnalyticsEvents;
  contexts: Pick<AnalyticsContexts, "bindUser">;
  now(): number;
  randomId(): string;
}
