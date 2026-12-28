import type { EmailReader, EmailContentInput, EmailContentStream, EmailInboxItem, EmailMessageView } from "../contracts";
import "server-only";
import type { EmailDependencies } from "../ports";
import { ActionError } from "@xsaas/saas-server/contracts/action-error.ts";
import { z } from "@xsaas/saas-server/contracts/validation.ts";
import { emailContentSchema, emailConversationSchema, emailCursorSchema, emailInboxSchema, emailMessageSchema, type EmailConversationInput, type EmailInboxInput } from "@xsaas/saas-server/modules/communications/schemas/email-inbox.schema.ts";
import { mapInBatches } from "@xsaas/saas-server/runtime/utils/async/map-in-batches.ts";

import { EMAIL_MAILBOX_KEY } from "../constants";
import { createEmailContentReader } from "./content";
import { emailReceipt } from "../receipt";
import type { EmailMessage } from "../model";
import { emailStorageFailure } from "../errors";

const CONTENT_READ_CONCURRENCY = 5;

// These services require an already authorized administrator. Web adapters use requireAdmin;
// machine adapters must assert the existing admin principal before calling them.

export function createEmailReader(dependencies: EmailDependencies): Pick<EmailReader, "listEmailConversations" | "getEmailConversation" | "getEmailMessage" | "openEmailContent"> {
  const { readEmailObject, readEmailText } = createEmailContentReader(dependencies);
  return { listEmailConversations, getEmailConversation, getEmailMessage, openEmailContent };

  async function listEmailConversations(input: EmailInboxInput): Promise<{ items: EmailInboxItem[]; nextCursor: string | null }> {
    validate({ schema: emailInboxSchema, input });
    const cursor = decodeCursor(input.cursor);
    const rows = await dependencies.repo.listInbox({
      mailboxKey: EMAIL_MAILBOX_KEY, attentionOnly: input.attentionOnly, boundary: cursor, limit: input.limit + 1,
    }).catch(emailStorageFailure);
    const page = rows.slice(0, input.limit);
    const last = page.at(-1)?.conversation;
    return {
      items: page.map(({ conversation, latestMessageId, needsAttention }) => ({
        conversationId: conversation.id, latestMessageId, subject: conversation.subject,
        externalAddress: conversation.externalAddress, lastActivityAt: conversation.lastActivityAt.toISOString(), needsAttention,
      })),
      nextCursor: rows.length > input.limit && last ? encodeCursor({ id: last.id, at: last.lastActivityAt.getTime() }) : null,
    };
  }

  async function getEmailConversation(input: EmailConversationInput): Promise<{ items: EmailMessageView[]; nextCursor: string | null }> {
    validate({ schema: emailConversationSchema, input });
    const cursor = decodeCursor(input.cursor);
    const rows = await dependencies.repo.listConversationMessages({
      conversationId: input.conversationId, mailboxKey: EMAIL_MAILBOX_KEY, boundary: cursor, limit: input.limit + 1,
    }).catch(emailStorageFailure);
    const page = rows.slice(0, input.limit);
    const last = page.at(-1);
    return {
      items: await mapInBatches({ items: page, batchSize: CONTENT_READ_CONCURRENCY, fn: messageView }),
      nextCursor: rows.length > input.limit && last ? encodeCursor({ id: last.id, at: last.createdAt.getTime() }) : null,
    };
  }

  async function getEmailMessage(input: { messageId: string }): Promise<EmailMessageView> {
    validate({ schema: emailMessageSchema, input });
    return messageView(await supportMessage(input.messageId));
  }

  /** Support only. Never returns a bucket key or a public URL, including for authentication mail. */
  async function openEmailContent(input: EmailContentInput): Promise<EmailContentStream> {
    validate({ schema: emailContentSchema, input });
    const message = await supportMessage(input.messageId);
    assertContentRetained(message);
    if (input.content.kind === "raw") {
      if (!message.rawKey) {
        throw new ActionError("EMAIL_CONTENT_UNAVAILABLE", { key: "Server.mailOutbound.unavailable" });
      }
      const object = await readEmailObject(message.rawKey);
      return { stream: object.body, contentType: "message/rfc822", downloadName: `${message.id}.eml`, bytes: object.size };
    }
    if (message.bodyState !== "ready" || !message.bodyGeneration) {
      throw new ActionError("EMAIL_CONTENT_UNAVAILABLE", { key: "Server.mailOutbound.unavailable" });
    }
    const attachment = await dependencies.repo.findAttachment({
      attachmentId: input.content.attachmentId, messageId: message.id, generation: message.bodyGeneration,
    }).catch(emailStorageFailure);
    if (!attachment) {
      throw new ActionError("EMAIL_NOT_FOUND", { key: "Server.mailOutbound.notFound" });
    }
    const object = await readEmailObject(attachment.bucketKey);
    return { stream: object.body, contentType: attachment.contentType, downloadName: attachment.filename ?? attachment.id, bytes: object.size };
  }

  async function supportMessage(messageId: string): Promise<EmailMessage> {
    const message = await dependencies.repo.findMessage({ messageId }).catch(emailStorageFailure);
    if (!message) {
      throw new ActionError("EMAIL_NOT_FOUND", { key: "Server.mailOutbound.notFound" });
    }
    if (message.purpose !== "support" || message.mailboxKey !== EMAIL_MAILBOX_KEY || !message.conversationId) {
      throw new ActionError("EMAIL_FORBIDDEN", { key: "Server.mailOutbound.unavailable" });
    }
    return message;
  }

  async function messageView(message: EmailMessage): Promise<EmailMessageView> {
    const retained = hasRetainedContent(message);
    const ready = retained && message.bodyState === "ready";
    const [text, parts] = await Promise.all([
      ready && message.bodyKey ? readEmailText(message.bodyKey) : null,
      ready && message.bodyGeneration ? dependencies.repo.listMessageAttachments({ messageId: message.id, generation: message.bodyGeneration }).catch(emailStorageFailure) : [],
    ]);
    return {
      messageId: message.id, conversationId: message.conversationId ?? "", direction: message.direction,
      receivedAt: message.receivedAt?.toISOString() ?? null, subject: message.subject,
      envelopeFrom: message.envelopeFrom, envelopeTo: message.envelopeTo, headerFrom: message.headerFrom,
      replyAddress: message.replyAddress, recipientAddress: message.recipientAddress, matchedUserId: message.matchedUserId,
      source: message.sourceKind && message.sourceId ? { kind: message.sourceKind, id: message.sourceId } : null,
      bodyState: retained ? message.bodyState : message.bodyState === "purging" ? "purging" : "expired",
      text, attachments: parts, receipt: message.direction === "outbound" ? emailReceipt(message) : null,
    };
  }

  function assertContentRetained(message: EmailMessage): void {
    if (!hasRetainedContent(message)) {
      throw new ActionError("EMAIL_CONTENT_EXPIRED", { key: "Server.mailOutbound.expired" });
    }
  }

  function hasRetainedContent(message: EmailMessage): boolean {
    return message.bodyState !== "purging" && message.bodyState !== "expired" && message.contentExpiresAt.getTime() > dependencies.now().getTime();
  }

  function validate<T>({ schema, input }: { schema: z.ZodType<T>; input: unknown }): void {
    if (!schema.safeParse(input).success) {
      throw new ActionError("EMAIL_INVALID_INPUT", { key: "Server.mailOutbound.invalid" });
    }
  }

  function decodeCursor(cursor: string | null) {
    if (cursor === null) {
      return null;
    }
    try {
      return emailCursorSchema.parse(JSON.parse(atob(cursor)));
    } catch {
      throw new ActionError("EMAIL_INVALID_INPUT", { key: "Server.mailOutbound.invalid" });
    }
  }

  function encodeCursor(cursor: z.output<typeof emailCursorSchema>): string {
    return btoa(JSON.stringify(cursor));
  }
}
