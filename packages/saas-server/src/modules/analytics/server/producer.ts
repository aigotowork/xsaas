import "server-only";
import type { AnalyticsEvent } from "../contracts";
import type { AnalyticsEvents, AnalyticsProducerInput } from "./contracts";
import type { AnalyticsDependencies } from "./ports";
import { ANALYTICS_EVENTS, createAnalyticsEvent } from "../catalog/events";
import { selectAnalyticsEligibility } from "../catalog/eligibility";
import { ANALYTICS_DELIVERY } from "../policy/index";

export function createAnalyticsEvents(dependencies: AnalyticsDependencies): AnalyticsEvents {
  return { record: recordAnalyticsEvent };

  async function recordAnalyticsEvent(input: AnalyticsProducerInput): Promise<{ status: string }> {
    let recordId: string | null = null;
    let status: string = "failed";
    try {
      const now = dependencies.now();
      const event = prepareAnalyticsEvent({ input, now });
      if (typeof event === "string") {
        return { status: event };
      }
      const persisted = await persistAnalyticsEvent({ input, event, now });
      status = persisted.status;
      recordId = persisted.recordId;
    } catch {
      return { status: "failed" };
    }
    if (recordId) {
      try {
        await dependencies.queue.enqueue({ recordId, runAt: dependencies.now() });
      } catch {
        // D1 remains pending; cron recovers a lost queue wakeup independently of the business write.
      }
    }
    return { status };
  }

  function prepareAnalyticsEvent({ input, now }: {
    input: AnalyticsProducerInput; now: number;
  }): AnalyticsEvent | "invalid_time" | "invalid_source" | "invalid_event" {
    if (!Number.isSafeInteger(input.occurredAt) || input.occurredAt < 0 || input.occurredAt > now) {
      return "invalid_time";
    }
    if (!input.sourceKey || input.sourceKey.length > ANALYTICS_DELIVERY.sourceKeyLength
      || /[\u0000-\u001f]/.test(input.sourceKey)) {
      return "invalid_source";
    }
    if (!Object.hasOwn(ANALYTICS_EVENTS, input.event.name)) {
      return "invalid_event";
    }
    const definition = ANALYTICS_EVENTS[input.event.name];
    const event = createAnalyticsEvent({ ...input.event, source: definition.source, policy: input.policy });
    if (!event || definition.source === "browser" || new TextEncoder().encode(JSON.stringify(event)).length > ANALYTICS_DELIVERY.payloadBytes) {
      return "invalid_event";
    }
    return event;
  }

  async function getAnalyticsEventEligibility({ input, now }: {
    input: AnalyticsProducerInput; now: number;
  }) {
    const context = input.contextId ? await dependencies.repo.contexts.find(input.contextId) : null;
    const eligibility = selectAnalyticsEligibility({
      enabled: dependencies.config().serverEnabled,
      consent: context && context.revokedAt === null ? "granted" : "denied",
      sourceSurface: input.sourceSurface, occurredAt: input.occurredAt, now,
      context: context?.clientId ? { ...context, clientId: context.clientId, sessionId: context.sessionId ?? undefined } : null,
      currentConsentRevision: context?.consentRevision ?? "",
    });
    return { context, eligibility };
  }

  async function persistAnalyticsEvent({ input, event, now }: {
    input: AnalyticsProducerInput; event: AnalyticsEvent; now: number;
  }): Promise<{ status: string; recordId: string | null }> {
    const { context, eligibility } = await getAnalyticsEventEligibility({ input, now });
    const state = eligibility.eligible ? "pending" : eligibility.reason === "expired_event" ? "expired" : "skipped";
    return dependencies.repo.outbox.persist({
      sourceKey: input.sourceKey, eventName: event.name, event: eligibility.eligible ? event : null,
      sourceSurface: input.sourceSurface, contextId: context?.id ?? null, consentRevision: context?.consentRevision ?? null,
      occurredAt: input.occurredAt, createdAt: now, updatedAt: now, mappingVersion: ANALYTICS_DELIVERY.mappingVersion,
      state, reason: eligibility.eligible ? null : eligibility.reason, attempts: 0, nextAttemptAt: eligibility.eligible ? now : null,
      dispatchAfter: null, claimToken: null, claimUntil: null,
      diagnosticUntil: now + ANALYTICS_DELIVERY.diagnosticsMs, purgeAt: now + ANALYTICS_DELIVERY.receiptMs,
    });
  }
}
