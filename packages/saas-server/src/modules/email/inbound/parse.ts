/** @aiPurpose Parse inbound content under a bounded lease and atomically commit its generation. */
import "server-only";
import type { EmailWorker } from "../contracts";
import type { EmailDependencies } from "../ports";
import type { EmailMessage } from "../model";

import { ActionError } from "@xsaas/saas-server/contracts/action-error.ts";
import { emailString, normalizeEmail } from "@xsaas/saas-server/contracts/validation.ts";
import { createRandomId } from "@xsaas/saas-server/runtime/utils/random-token.ts";
import { EMAIL_MAILBOX_KEY, EMAIL_MAX_ATTEMPTS, EMAIL_PARSE_LEASE_MS, EMAIL_R2_PREFIX, EMAIL_WORK_DELAY_MS } from "../constants";
import { createEmailContentReader } from "../reading/content";
import { parseSupportRecipient } from "../rules";
import { compatibleEmailContact, parseInboundBytes } from "./parsed";

/** @aiPurpose Bind parsing to invocation resources. @aiUsage Only the worker resolves this factory; identity matches annotate mail and never authorize a sender. */
export function createEmailParser(dependencies: EmailDependencies): Pick<EmailWorker, "parseInboundEmail"> {
  const { readEmailObject } = createEmailContentReader(dependencies);
  return { parseInboundEmail };

  /** Repeatable Queue work; the parse lease never authorizes a transport send. */
  async function parseInboundEmail({ messageId }: { messageId: string }): Promise<{ state: "completed" | "held" | "failed" }> {
    const now = dependencies.now();
    const generation = createRandomId();
    const leaseUntil = new Date(now.getTime() + EMAIL_PARSE_LEASE_MS);
    const message = await dependencies.repo.claimInboundParse({ messageId, now, leaseUntil });
    if (!message) {
      return { state: "held" };
    }
    try {
      if (!message.rawKey) {
        throw new ActionError("EMAIL_CONTENT_UNAVAILABLE", { key: "Server.mailOutbound.unavailable" });
      }
      const raw = await readEmailObject(message.rawKey);
      const parsed = await parseInboundBytes(await raw.arrayBuffer());
      const envelopeAddress = message.envelopeFrom && emailString().safeParse(message.envelopeFrom).success ? message.envelopeFrom : null;
      const replyAddress = parsed.replyAddress ?? (!parsed.ambiguousReply && !parsed.ambiguousFrom ? envelopeAddress : null);
      const contact = parsed.headerFrom ?? envelopeAddress;
      const target = await findConversation({ message, contact, inReplyTo: parsed.inReplyTo, references: parsed.references });
      const matchedUserId = parsed.headerFrom ? await dependencies.identities.matchVerifiedAddress({ address: normalizeEmail(parsed.headerFrom) }) : null;
      const { bodyKey, parts } = await stageParsedContent({ message, generation, parsed });
      // A stale worker can stage rows, but the same batch removes its uncommitted generation.
      // Every subsequent projection is conditioned on the committed generation.
      const committed = await dependencies.repo.commitInboundParse({
        messageId, generation, parseLeaseUntil: leaseUntil, parseAttempts: message.parseAttempts,
        targetConversationId: target, originalConversationId: message.conversationId,
        externalAddress: contact, headerFrom: parsed.headerFrom, replyAddress, matchedUserId,
        subject: parsed.subject, rfcMessageId: parsed.rfcMessageId, inReplyTo: parsed.inReplyTo,
        references: parsed.references, bodyKey, attachments: parts, now: dependencies.now(),
      });
      return { state: committed ? "completed" : "held" };
    } catch (error) {
      const code = parseFailureCode(error);
      const retry = code !== "EMAIL_PARSE_LIMIT" && message.parseAttempts < EMAIL_MAX_ATTEMPTS;
      const failureAt = dependencies.now();
      await dependencies.repo.failInboundParse({
        messageId, parseLeaseUntil: leaseUntil, parseAttempts: message.parseAttempts,
        code, retryAt: retry ? new Date(failureAt.getTime() + EMAIL_WORK_DELAY_MS) : null, now: failureAt,
      });
      return { state: "failed" };
    }
  }

  async function stageParsedContent({ message, generation, parsed }: {
    message: EmailMessage; generation: string; parsed: Awaited<ReturnType<typeof parseInboundBytes>>;
  }) {
    const prefix = `${EMAIL_R2_PREFIX}inbound/${message.ingestToken}/parsed/${generation}`;
    const bodyKey = `${prefix}/text.txt`;
    if (!await dependencies.content.put(bodyKey, parsed.text, { httpMetadata: { contentType: "text/plain; charset=utf-8" } })) {
      throw new ActionError("EMAIL_STORAGE_UNAVAILABLE", { key: "Server.mailOutbound.unavailable" });
    }
    const parts = [];
    for (const part of parsed.attachments) {
      const bucketKey = `${prefix}/parts/${part.partOrdinal}`;
      if (!await dependencies.content.put(bucketKey, part.content)) {
        throw new ActionError("EMAIL_STORAGE_UNAVAILABLE", { key: "Server.mailOutbound.unavailable" });
      }
      const { content: __content, ...metadata } = part;
      parts.push({ ...metadata, messageId: message.id, generation, bucketKey });
    }
    return { bodyKey, parts };
  }

  function parseFailureCode(error: unknown): string {
    if (error instanceof ActionError) {
      return error.code;
    }
    return error instanceof Error && "code" in error && String(error.code).startsWith("EMAX") ? "EMAIL_PARSE_LIMIT" : "EMAIL_CONTENT_UNAVAILABLE";
  }

  async function findConversation({ message, contact, inReplyTo, references }: {
    message: EmailMessage; contact: string | null; inReplyTo: string | null; references: string[];
  }): Promise<string> {
    const fallback = message.conversationId;
    if (!fallback) {
      throw new ActionError("EMAIL_CONTENT_UNAVAILABLE", { key: "Server.mailOutbound.unavailable" });
    }
    const baseAddress = dependencies.config.replyTo;
    const recipient = baseAddress && message.envelopeTo ? parseSupportRecipient({ address: message.envelopeTo, baseAddress }) : null;
    if (recipient?.detail) {
      const conversation = await dependencies.repo.findConversationByReplyToken({ replyToken: recipient.detail, mailboxKey: EMAIL_MAILBOX_KEY });
      return conversation && compatibleEmailContact({ contact: conversation.externalAddress, address: contact }) ? conversation.id : fallback;
    }
    const ids = [...new Set([inReplyTo, ...references].filter((id): id is string => !!id))];
    if (ids.length === 0) {
      return fallback;
    }
    const candidates = await dependencies.repo.findThreadConversations({ rfcMessageIds: ids, mailboxKey: EMAIL_MAILBOX_KEY });
    return candidates.length === 1 && compatibleEmailContact({ contact: candidates[0].externalAddress, address: contact }) ? candidates[0].id : fallback;
  }
}
