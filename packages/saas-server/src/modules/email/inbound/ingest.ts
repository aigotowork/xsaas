import type { EmailReceiver, IngestEmailInput } from "../contracts";
import "server-only";
import type { EmailDependencies } from "../ports";

import { ActionError } from "@xsaas/saas-server/contracts/action-error.ts";
import { normalizeEmail } from "@xsaas/saas-server/contracts/validation.ts";
import { createRandomId, hashToken } from "@xsaas/saas-server/runtime/utils/random-token.ts";

import { EMAIL_CONTENT_RETENTION_MS, EMAIL_MAILBOX_KEY, EMAIL_R2_PREFIX, EMAIL_RAW_MAX_BYTES, EMAIL_WORK_DELAY_MS } from "../constants";
import { parseSupportRecipient } from "../rules";
import { readInboundBytes } from "./raw";

export function createEmailReceiver(dependencies: EmailDependencies): EmailReceiver {
  return { ingestEmail };

  /** Trusted Worker entry; resolves only after raw bytes and the primary D1 receipt are durable. */
  async function ingestEmail(input: IngestEmailInput) {
    const baseAddress = dependencies.config.replyTo;
    const recipient = baseAddress ? parseSupportRecipient({ address: input.envelopeTo, baseAddress }) : null;
    const receivedAt = new Date(input.receivedAt);
    if (!baseAddress || !recipient || !Number.isFinite(receivedAt.getTime())) {
      await input.raw.cancel();
      throw new ActionError("EMAIL_INVALID_INPUT", { key: "Server.mailOutbound.invalid" });
    }
    if (input.rawBytesHint > EMAIL_RAW_MAX_BYTES) {
      await input.raw.cancel();
      throw new ActionError("EMAIL_CONTENT_TOO_LARGE", { key: "Server.mailOutbound.invalid" });
    }
    const { content, fingerprint } = await readInboundBytes(input.raw);
    const ingestToken = createRandomId();
    const replyToken = createRandomId();
    const rawKey = `${EMAIL_R2_PREFIX}inbound/${ingestToken}/raw.eml`;
    const ingestDedupeKey = await hashToken(JSON.stringify([
      EMAIL_MAILBOX_KEY,
      input.envelopeFrom ? normalizeEmail(input.envelopeFrom) : null,
      [normalizeEmail(baseAddress), recipient.detail],
      fingerprint,
    ]));
    const stored = await dependencies.content.put(rawKey, content, {
      httpMetadata: { contentType: "message/rfc822" },
      customMetadata: { schemaVersion: "1", receivedAt: receivedAt.toISOString() },
    });
    if (!stored) {
      throw new ActionError("EMAIL_STORAGE_UNAVAILABLE", { key: "Server.mailOutbound.unavailable" });
    }
    const now = dependencies.now();
    await dependencies.repo.acceptInboundEmail({
      replyToken, ingestToken, ingestDedupeKey, rawFingerprint: fingerprint,
      envelopeFrom: input.envelopeFrom || null, envelopeTo: input.envelopeTo, rawKey,
      receivedAt, contentExpiresAt: new Date(receivedAt.getTime() + EMAIL_CONTENT_RETENTION_MS), now,
    });
    const message = await dependencies.repo.findInboundByDedupeKey({ ingestDedupeKey });
    if (!message?.conversationId || !message.rawKey || !await dependencies.content.head(message.rawKey)) {
      throw new ActionError("EMAIL_STORAGE_UNAVAILABLE", { key: "Server.mailOutbound.unavailable" });
    }
    if (message.ingestToken === ingestToken) {
      // Queue failure leaves a durable parse job for the scheduler recovery scan.
      await dependencies.wakeup({ kind: "parse", messageId: message.id, runAt: now.toISOString() })
        .then(async () => {
          await dependencies.repo.recordInitialParseWakeup({
            messageId: message.id, now: dependencies.now(),
            dispatchAfter: new Date(now.getTime() + EMAIL_WORK_DELAY_MS),
          });
        })
        .catch(() => undefined);
    }
    return { disposition: message.ingestToken === ingestToken ? "stored" as const : "duplicate" as const, messageId: message.id, conversationId: message.conversationId };
  }
}
