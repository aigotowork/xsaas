/** @aiPurpose Claim analytics records, recheck consent and retain uncertain transport outcomes. */
import "server-only";
import { selectAnalyticsEligibility } from "../catalog/eligibility";
import type { AnalyticsBrowserContext, AnalyticsEligibility } from "../contracts";
import { ANALYTICS_DELIVERY, classifyAnalyticsResponse, createMeasurementPayload, selectAnalyticsRetry } from "../policy/index";
import type { AnalyticsOutboxRecord } from "../model/index";
import type { AnalyticsContexts, AnalyticsDelivery } from "./contracts";
import type { AnalyticsDependencies } from "./ports";
import type { AnalyticsClaimResult } from "@xsaas/saas-server/modules/analytics/repository/index.ts";

export function createAnalyticsSender({ dependencies, contexts }: { dependencies: AnalyticsDependencies; contexts: AnalyticsContexts }): AnalyticsDelivery["deliver"] {
  return deliverAnalyticsRecord;

  /** @aiUsage Queue carries only a D1 record ID. Claims prevent concurrent sends; expired claims stay uncertain. */
  async function deliverAnalyticsRecord({ recordId, now = dependencies.now() }: { recordId: string; now?: number }): Promise<void> {
    const claimToken = dependencies.randomId();
    const record = await dependencies.repo.outbox.claim({ recordId, claimToken, now });
    if (!record) {
      return;
    }
    const priorUnknown = record.reason === "transport_unknown";
    if (!record.event || record.mappingVersion !== ANALYTICS_DELIVERY.mappingVersion) {
      await finishClaim({ recordId, claimToken, state: priorUnknown ? "unknown" : "skipped", reason: "invalid_persisted_event" });
      return;
    }
    const config = dependencies.config();
    if (!config.serverEnabled || !config.measurementId || !config.apiSecret) {
      await finishClaim({ recordId, claimToken, state: priorUnknown ? "unknown" : "skipped", reason: "configuration_unavailable" });
      return;
    }
    // This is the last awaited read before fetch. A withdrawal after fetch starts cannot cancel its remote outcome.
    const context = await contexts.read({ contextId: record.contextId, now: dependencies.now() });
    const sendAt = dependencies.now();
    const eligibility = selectAnalyticsEligibility({
      enabled: config.serverEnabled, consent: context ? "granted" : "denied", sourceSurface: record.sourceSurface,
      occurredAt: record.occurredAt, now: sendAt, context, currentConsentRevision: record.consentRevision ?? "",
    });
    if (!context || !eligibility.eligible) {
      await finishClaim({ recordId, claimToken, ...selectContextClaimRefusal({ context, eligibility, priorUnknown }) });
      return;
    }
    const payload = createMeasurementPayload({ event: record.event, context, occurredAt: record.occurredAt, sourceSurface: record.sourceSurface, now: sendAt });
    let outcome: ReturnType<typeof classifyAnalyticsResponse>;
    try {
      const status = await dependencies.transport.send({ measurementId: config.measurementId, apiSecret: config.apiSecret, payload });
      outcome = classifyAnalyticsResponse(status);
    } catch {
      // Never expose a fetch error: its URL contains the Worker-only MP credential.
      outcome = "unknown";
    }
    await settleDelivery({ recordId, claimToken, record, priorUnknown, outcome });
  }

  async function settleDelivery({ recordId, claimToken, record, priorUnknown, outcome }: {
    recordId: string; claimToken: string; record: AnalyticsOutboxRecord; priorUnknown: boolean; outcome: ReturnType<typeof classifyAnalyticsResponse>;
  }): Promise<void> {
    if (outcome === "accepted") {
      await finishClaim({ recordId, claimToken, state: "accepted", reason: null });
      return;
    }
    if (outcome === "permanent" || outcome === "permanent-schema-error") {
      await finishClaim({ recordId, claimToken, state: priorUnknown ? "unknown" : "skipped",
        reason: outcome === "permanent-schema-error" ? "permanent_schema_error" : "permanent_provider_error" });
      return;
    }
    const retry = selectAnalyticsRetry({ attempts: record.attempts, occurredAt: record.occurredAt,
      now: dependencies.now(), unknown: priorUnknown || outcome === "unknown" });
    await finishClaim({ recordId, claimToken, ...retry });
    if (retry.nextAttemptAt !== null) {
      try {
        await dependencies.queue.enqueue({ recordId, runAt: retry.nextAttemptAt });
      } catch {
        // A lost wakeup leaves the durable due time for cron recovery.
      }
    }
  }

  async function finishClaim(input: Omit<AnalyticsClaimResult, "now">): Promise<void> {
    await dependencies.repo.outbox.finish({ ...input, now: dependencies.now() });
  }
}

function selectContextClaimRefusal({ context, eligibility, priorUnknown }: { context: AnalyticsBrowserContext | null; eligibility: AnalyticsEligibility; priorUnknown: boolean }): Pick<AnalyticsClaimResult, "state" | "reason"> {
  const reason = !context ? "consent_revoked_or_expired" : !eligibility.eligible ? eligibility.reason : "no_browser_context";
  return { state: priorUnknown ? "unknown" : reason === "expired_event" ? "expired" : "skipped", reason };
}
