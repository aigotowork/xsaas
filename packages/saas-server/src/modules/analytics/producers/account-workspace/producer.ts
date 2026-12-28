/** @aiPurpose Persist approved account/workspace projections without affecting committed business outcomes. */
import "server-only";

import type { AccountWorkspaceAnalytics, AccountWorkspaceAnalyticsDependencies } from "./contracts";
import { createAnalyticsEvent } from "../../catalog/events";
import type { AnalyticsPolicy, AnalyticsValue } from "../../contracts";
import { selectAccountWorkspaceAnalytics, type AccountWorkspaceAttribution, type AccountWorkspaceFact } from "./facts";

const ACCOUNT_WORKSPACE_POLICY: AnalyticsPolicy = { locales: [], items: [], currencyMinorUnits: {}, pages: [] };

export function createAccountWorkspaceAnalytics({ events, contexts, now, randomId }: AccountWorkspaceAnalyticsDependencies): AccountWorkspaceAnalytics {
  return { recordLogin: recordAccountWorkspaceLogin, bindAuthentication: bindAccountWorkspaceAuthentication, recordFact: recordAccountWorkspaceFact };

  /** @aiPurpose Assign a nonsecret identity to an explicit successful authentication. @aiUsage Call after session/cookie success; never use for enrollment, registration or refresh. */
  async function recordAccountWorkspaceLogin({ analytics, method, userId }: {
    analytics?: AccountWorkspaceAttribution;
    method: AnalyticsValue<"method">;
    userId: string;
  }): Promise<void> {
    if (!analytics?.contextId) {
      return;
    }
    const occurredAt = now();
    try {
      const boundAnalytics = await bindAccountWorkspaceAuthentication({ analytics, userId });
      if (!boundAnalytics) {
        return;
      }
      await recordAccountWorkspaceFact({
        analytics: boundAnalytics,
        fact: { kind: "authenticated", attemptId: randomId(), method, intent: "explicit_login", occurredAt },
      });
    } catch {
      console.error("Account/workspace analytics recording failed");
    }
  }

  /** @aiPurpose Preserve pre-login facts through the first trusted session handoff. @aiUsage Call only after a successful session write with the account resolved by the auth service; never pass browser identity. */
  async function bindAccountWorkspaceAuthentication({ analytics, userId }: {
    analytics?: AccountWorkspaceAttribution;
    userId: string;
  }): Promise<AccountWorkspaceAttribution | undefined> {
    if (!analytics?.contextId || analytics.sourceSurface !== "web") {
      return undefined;
    }
    try {
      return await contexts.bindUser({ contextId: analytics.contextId, userId }) ? analytics : undefined;
    } catch {
      return undefined;
    }
  }

  /** @aiPurpose Record one committed fact with explicitly supplied attribution. @aiUsage Shared services omit attribution for REST/MCP; this function never reads request cookies. */
  async function recordAccountWorkspaceFact({ fact, analytics }: {
    fact: AccountWorkspaceFact;
    analytics?: AccountWorkspaceAttribution;
  }): Promise<void> {
    if (!analytics?.contextId || analytics.sourceSurface !== "web") {
      return;
    }
    try {
      const projection = selectAccountWorkspaceAnalytics(fact);
      if (!projection) {
        return;
      }
      const event = createAnalyticsEvent({ ...projection.event, source: projection.source, policy: ACCOUNT_WORKSPACE_POLICY });
      if (!event) {
        return;
      }
      await events.record({
        sourceKey: projection.sourceKey,
        occurredAt: projection.occurredAt,
        event,
        policy: ACCOUNT_WORKSPACE_POLICY,
        sourceSurface: analytics.sourceSurface,
        contextId: analytics.contextId,
      });
    } catch {
      console.error("Account/workspace analytics recording failed");
    }
  }
}
