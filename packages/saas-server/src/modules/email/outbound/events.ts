/** @aiPurpose Retains and atomically projects trustworthy Cloudflare email delivery observations. */
import "server-only";
import type { EmailDependencies } from "../ports";
import { ActionError } from "@xsaas/saas-server/contracts/action-error.ts";
import { normalizeEmail } from "@xsaas/saas-server/contracts/validation.ts";
import { emailProviderEventSchema, emailSendingQueueEventSchema } from "@xsaas/saas-server/modules/communications/schemas/email-event.schema.ts";
import type { EmailProviderEvent } from "../contracts";
import { emailStorageFailure } from "../errors";

const MAX_EVENT_BYTES = 32 * 1024;
const EVENT_TYPE_PREFIX = "cf.email.sending.message.";

export function createEmailEvents(dependencies: EmailDependencies) {
  return { recordEmailDeliveryEvent, reconcileEmailDelivery, handleEmailSendingEvent };

  /** @aiPurpose Commits event identity and a ledger-derived projection in one D1 batch. @aiUsage Call only for a configured trusted queue producer. */
  async function recordEmailDeliveryEvent({ event }: { event: EmailProviderEvent }): Promise<{ state: "recorded" | "duplicate" | "unmatched" }> {
    const validated = emailProviderEventSchema.parse(event);
    const config = dependencies.config;
    const sendingDomain = config.from?.split("@")[1]?.toLowerCase();
    if (validated.domain.toLowerCase() !== sendingDomain || (!config.accountId || validated.accountId !== config.accountId)) {
      throw new ActionError("EMAIL_FORBIDDEN", { key: "Client.Errors.unexpected" });
    }
    if ((validated.type === "deferred") === validated.terminal) {
      throw new ActionError("EMAIL_INVALID_INPUT", { key: "Client.Errors.unexpected" });
    }
    const recipient = normalizeEmail(validated.recipient);
    const now = dependencies.now();
    return await dependencies.repo.recordProviderEvent({
      event: {
        accountId: validated.accountId, eventId: validated.eventId, providerMessageId: validated.providerMessageId,
        recipient, occurredAt: validated.occurredAt, type: validated.type,
        terminal: validated.terminal, reasonCode: validated.reasonCode,
      },
      recipient, now,
    }).catch(emailStorageFailure);
  }

  /** @aiPurpose Connects events that arrived before the send result was committed. @aiUsage Invoke after persisting the exact provider message ID, never match by subject/time. */
  async function reconcileEmailDelivery({ providerMessageId }: { providerMessageId: string }): Promise<void> {
    await dependencies.repo.reconcileProviderDelivery({ providerMessageId, now: dependencies.now() }).catch(emailStorageFailure);
  }

  /** @aiPurpose Normalizes a genuine platform queue message while keeping unknown schemas out of scheduler retries. @aiUsage The Worker queue adapter supplies the trusted body. */
  async function handleEmailSendingEvent({ body }: { body: unknown }): Promise<void> {
    if (new TextEncoder().encode(JSON.stringify(body)).byteLength > MAX_EVENT_BYTES) {
      console.warn("Email lifecycle event exceeds parser budget");
      return;
    }
    const parsed = emailSendingQueueEventSchema.safeParse(body);
    if (!parsed.success || parsed.data.type !== `${EVENT_TYPE_PREFIX}${parsed.data.payload.delivery.status}`) {
      console.warn("Unsupported email lifecycle event");
      return;
    }
    const { payload, metadata, source } = parsed.data;
    try {
      await recordEmailDeliveryEvent({ event: {
      accountId: metadata.accountId,
      subscriptionId: metadata.eventSubscriptionId,
      domain: source.domain,
      schemaVersion: 1,
      eventId: payload.eventId,
      providerMessageId: payload.messageId,
      recipient: payload.recipient,
      occurredAt: metadata.eventTimestamp,
      type: payload.delivery.status,
      terminal: payload.terminal,
      reasonCode: payload.failure?.reason ?? payload.rejection?.reason ?? payload.bounce?.classification ?? null,
      } });
    } catch (error) {
      if (error instanceof ActionError && (error.code === "EMAIL_FORBIDDEN" || error.code === "EMAIL_INVALID_INPUT")) {
        console.warn("Rejected email lifecycle event source or semantics");
        return;
      }
      throw error;
    }
  }
}
