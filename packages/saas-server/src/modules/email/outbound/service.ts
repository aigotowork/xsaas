/** @aiPurpose Accepts support and transactional mail durably before any transport effect. */
import "server-only";
import type { EmailDependencies } from "../ports";
import { ActionError } from "@xsaas/saas-server/contracts/action-error.ts";
import { emailSendJobPayloadSchema } from "../transactional-payload";
import { emailString, normalizeEmail, z } from "@xsaas/saas-server/contracts/validation.ts";
import { emailRequestKeySchema, replyToEmailSchema, sendEmailSchema } from "@xsaas/saas-server/modules/communications/schemas/email.schema.ts";
import { createBase64UrlToken } from "@xsaas/saas-server/runtime/utils/random-token.ts";
import { EMAIL_VERIFICATION_TOKEN_EXPIRATION_SECONDS, PASSWORD_RESET_TOKEN_EXPIRATION_SECONDS, TEAM_INVITATION_EXPIRY_DAYS } from "@xsaas/app/config/constants.ts";
import { EMAIL_BODY_MAX_BYTES, EMAIL_CONTENT_RETENTION_MS, EMAIL_MAILBOX_KEY, EMAIL_R2_PREFIX, EMAIL_REQUEST_FUTURE_TOLERANCE_MS, EMAIL_REQUEST_WINDOW_MS, EMAIL_SUBJECT_MAX_LENGTH, EMAIL_WORK_DELAY_MS } from "../constants";
import type { EmailAdmission, EmailCommand, EmailRequestKey, EmailRequestLookup, ReplyToEmailInput, SendEmailInput, TransactionalEmailInput, PreparedEmailMessage } from "../contracts";
import type { EmailMessage } from "../model";
import { buildSupportReplyAddress } from "../rules";
import { emailStorageFailure } from "../errors";
import { emailReceipt } from "../receipt";

const AUTHENTICATION_EMAIL_MAX_AGE_MS: Partial<Record<TransactionalEmailInput["payload"]["template"], number>> = {
  "email-verification": EMAIL_VERIFICATION_TOKEN_EXPIRATION_SECONDS * 1000,
  "password-reset": PASSWORD_RESET_TOKEN_EXPIRATION_SECONDS * 1000,
  "team-invitation": TEAM_INVITATION_EXPIRY_DAYS * 24 * 60 * 60 * 1000,
};

type OutboundEmailDependencies = Pick<EmailDependencies,
  "repo" | "content" | "wakeup" | "simulated" | "now" | "renderTransactional" | "logSimulation"
> & {
  config: Pick<EmailDependencies["config"], "from" | "fromName" | "replyTo">;
  identities: Pick<EmailDependencies["identities"], "verifiedRecipient">;
};

export function createOutboundService(dependencies: OutboundEmailDependencies) {
  return { sendEmail, replyToEmail, findEmailRequest, submitTransactionalEmail, readPreparedEmail };

  /** @aiPurpose Accepts one plain-text support contact. @aiUsage Trusted server callers authorize the actor; user targets resolve only after idempotency lookup. */
  async function sendEmail(input: SendEmailInput): Promise<EmailAdmission> {
    const command = parseCommand({ schema: sendEmailSchema, input });
    const intent = canonicalIntent({ kind: "contact", ...command });
    const replay = await replayEmail({ command, intent });
    if (replay) {
      return replay;
    }
    assertFreshCommand(command);
    const recipient = command.recipient.kind === "external"
      ? { address: normalizeEmail(command.recipient.address), userId: null }
      : await resolveUserRecipient(command.recipient.userId);
    const replyToken = createBase64UrlToken(16);
    const builder = supportBuilder({ recipient: recipient.address, subject: command.content.subject, text: command.content.text, replyToken, headers: {} });
    return await persistEmail({ command, intent, commandKind: "contact", purpose: "support", activityType: "support-contact", builder,
      userId: recipient.userId, replyToken, conversationId: null, inReplyTo: null, references: [], contentExpiresAt: new Date(dependencies.now().getTime() + EMAIL_CONTENT_RETENTION_MS) });
  }

  /** @aiPurpose Accepts a reply to a ready inbound message. @aiUsage Resolves a single stored reply target and preserves genuine RFC threading headers. */
  async function replyToEmail(input: ReplyToEmailInput): Promise<EmailAdmission> {
    const command = parseCommand({ schema: replyToEmailSchema, input });
    const intent = canonicalIntent({ kind: "reply", ...command });
    const replay = await replayEmail({ command, intent });
    if (replay) {
      return replay;
    }
    assertFreshCommand(command);
    const inbound = await readOutboundMessage({ messageId: command.inboundMessageId });
    if (!inbound || inbound.direction !== "inbound" || inbound.purpose !== "support" || inbound.mailboxKey !== EMAIL_MAILBOX_KEY || inbound.bodyState !== "ready" || !inbound.conversationId || inbound.purgingAt || inbound.contentExpiresAt.getTime() <= dependencies.now().getTime()) {
      throw new ActionError("EMAIL_REPLY_UNAVAILABLE", { key: "Server.mailOutbound.unavailable" });
    }
    const address = inbound.replyAddress;
    if (!address || !emailString().safeParse(address).success) {
      throw new ActionError("EMAIL_REPLY_ADDRESS_INVALID", { key: "Server.mailOutbound.invalid" });
    }
    const conversation = await dependencies.repo.findConversation({ conversationId: inbound.conversationId }).catch(emailStorageFailure);
    if (!conversation) {
      throw new ActionError("EMAIL_NOT_FOUND", { key: "Server.mailOutbound.notFound" });
    }
    const subject = /^re:/i.test(inbound.subject ?? "") ? inbound.subject ?? "" : `Re: ${inbound.subject ?? ""}`;
    const headers = replyHeaders({ rfcMessageId: inbound.rfcMessageId, references: inbound.references });
    const builder = supportBuilder({ recipient: normalizeEmail(address), subject: subject.slice(0, EMAIL_SUBJECT_MAX_LENGTH), text: command.text, replyToken: conversation.replyToken, headers });
    return await persistEmail({ command, intent, commandKind: "reply", purpose: "support", activityType: "support-reply", builder,
      userId: inbound.matchedUserId, replyToken: null, conversationId: conversation.id, inReplyTo: headers["In-Reply-To"] ?? null,
      references: headers.References?.split(" ") ?? [], contentExpiresAt: new Date(dependencies.now().getTime() + EMAIL_CONTENT_RETENTION_MS) });
  }

  /** @aiPurpose Restores a lost acceptance response by the original source and key. @aiUsage Retired credentials return original IDs and can never create new mail. */
  async function findEmailRequest(input: EmailRequestKey): Promise<EmailRequestLookup> {
    const command = parseCommand({ schema: emailRequestKeySchema, input });
    const request = await readEmailRequest(command);
    if (!request) {
      return { state: "not-found" };
    }
    const message = request.messageId ? await readOutboundMessage({ messageId: request.messageId }) : null;
    if (request.retiredAt || !message) {
      return { state: "retired", messageId: request.originalMessageId, conversationId: request.originalConversationId, acceptedAt: request.acceptedAt.toISOString(), retiredAt: (request.retiredAt ?? request.updatedAt).toISOString() };
    }
    return { state: "found", receipt: emailReceipt(message) };
  }

  /** @aiPurpose Accepts the five existing transactional templates without support prerequisites. @aiUsage Authentication payloads require their original absolute expiry and remain inaccessible through support reads. */
  async function submitTransactionalEmail(input: TransactionalEmailInput): Promise<EmailAdmission> {
    parseCommand({ schema: emailRequestKeySchema, input });
    const payload = parseCommand({ schema: emailSendJobPayloadSchema, input: input.payload });
    const command = { source: input.source, requestKey: input.requestKey, requestedAt: input.requestedAt };
    const intent = canonicalIntent({ kind: "transactional", ...command, payload, contentExpiresAt: input.contentExpiresAt });
    const replay = await replayEmail({ command, intent });
    if (replay) {
      return replay;
    }
    assertFreshCommand(command);
    const contentExpiresAt = transactionalContentExpiry({ template: payload.template, contentExpiresAt: input.contentExpiresAt, requestedAt: input.requestedAt, now: dependencies.now().getTime() });
    const rendered = await dependencies.renderTransactional(payload).catch(emailStorageFailure);
    const config = dependencies.config;
    if (!config.from) {
      throw new ActionError("EMAIL_FROM_MISSING", { key: "Server.mailOutbound.unavailable" });
    }
    const builder: PreparedEmail["builder"] = {
      to: normalizeEmail(rendered.to), from: config.fromName ? { email: config.from, name: config.fromName } : config.from,
      subject: rendered.subject, text: rendered.text ?? "", ...(rendered.html ? { html: rendered.html } : {}),
      ...(config.replyTo ? { replyTo: config.replyTo } : {}), headers: { "X-Transactional-Email-Type": payload.template },
    };
    return await persistEmail({ command, intent, commandKind: "transactional", purpose: "transactional", activityType: payload.template, builder,
      userId: null, replyToken: null, conversationId: null, inReplyTo: null, references: [],
      contentExpiresAt });
  }

  function transactionalContentExpiry({ template, contentExpiresAt, requestedAt, now }: { template: TransactionalEmailInput["payload"]["template"]; contentExpiresAt: string | null; requestedAt: string; now: number }): Date {
    const expiry = contentExpiresAt === null ? null : Date.parse(contentExpiresAt);
    const maxAge = AUTHENTICATION_EMAIL_MAX_AGE_MS[template];
    if (maxAge !== undefined && (expiry === null || expiry > Date.parse(requestedAt) + maxAge)) {
      throw new ActionError("EMAIL_CONTENT_EXPIRED", { key: "Server.mailOutbound.expired" });
    }
    if (expiry !== null && (!Number.isFinite(expiry) || expiry <= now)) {
      throw new ActionError("EMAIL_CONTENT_EXPIRED", { key: "Server.mailOutbound.expired" });
    }
    return new Date(Math.min(expiry ?? Infinity, now + EMAIL_CONTENT_RETENTION_MS));
  }

  /** @aiPurpose Loads a private outbound snapshot solely for an authorized send. @aiUsage General support readers must first enforce purpose and expiry. */
  async function readPreparedEmail(key: string): Promise<PreparedEmail> {
    const object = await dependencies.content.get(key).catch(emailStorageFailure);
    if (!object || object.size > EMAIL_BODY_MAX_BYTES) {
      throw new ActionError("EMAIL_CONTENT_UNAVAILABLE", { key: "Server.mailOutbound.unavailable" });
    }
    return await object.json<PreparedEmail>().catch(emailStorageFailure);
  }

  async function persistEmail(input: PersistEmailInput): Promise<EmailAdmission> {
    const preparedKey = `${EMAIL_R2_PREFIX}outbound/${createBase64UrlToken(24)}/prepared.json`;
    const prepared: PreparedEmail = { schemaVersion: 1, intent: input.intent, builder: input.builder, text: input.builder.text, subject: input.builder.subject };
    const serialized = JSON.stringify(prepared);
    if (new TextEncoder().encode(serialized).byteLength > EMAIL_BODY_MAX_BYTES) {
      throw new ActionError("EMAIL_CONTENT_TOO_LARGE", { key: "Server.mailOutbound.invalid" });
    }
    await dependencies.content.put(preparedKey, serialized, { httpMetadata: { contentType: "application/json" } }).catch(emailStorageFailure);
    const bodyKey = input.purpose === "support" ? preparedKey.replace("prepared.json", "body.txt") : null;
    if (bodyKey) {
      await dependencies.content.put(bodyKey, input.builder.text, { httpMetadata: { contentType: "text/plain; charset=utf-8" } }).catch(emailStorageFailure);
    }
    let message: EmailMessage;
    try {
      message = await dependencies.repo.acceptOutboundEmail({
        command: input.command, commandKind: input.commandKind, purpose: input.purpose, activityType: input.activityType,
        preparedKey, bodyKey, senderAddress: typeof input.builder.from === "string" ? input.builder.from : input.builder.from.email,
        recipientAddress: input.builder.to, maskedRecipient: maskEmailRecipient(input.builder.to), userId: input.userId,
        subject: input.builder.subject, replyAddress: input.builder.replyTo ?? null, conversationId: input.conversationId,
        replyToken: input.replyToken, inReplyTo: input.inReplyTo, references: input.references,
        contentExpiresAt: input.contentExpiresAt, simulated: dependencies.simulated, now: dependencies.now(),
      });
    } catch (error) {
      // A unique-key race or a lost batch response is resolved from primary before reporting failure.
      const replay = await replayEmail({ command: input.command, intent: input.intent });
      if (replay) {
        return replay;
      }
      emailStorageFailure(error);
    }
    const receipt = emailReceipt(message);
    if (dependencies.simulated && input.purpose === "transactional") {
      dependencies.logSimulation({ ...input.builder, type: input.activityType });
    } else if (!dependencies.simulated) {
      try {
        await dependencies.wakeup({ kind: "send", messageId: message.id, runAt: dependencies.now().toISOString() });
        receipt.queue = "dispatched";
        const now = dependencies.now();
        await dependencies.repo.recordAcceptedOutboundWakeup({
          messageId: message.id, now, dispatchAfter: new Date(now.getTime() + EMAIL_WORK_DELAY_MS),
        });
      } catch {
        receipt.queue = "pending";
      }
    }
    return { disposition: "created", receipt };
  }

  async function replayEmail({ command, intent }: { command: EmailCommand; intent: string }): Promise<EmailAdmission | null> {
    const request = await readEmailRequest(command);
    if (!request) {
      return null;
    }
    if (request.retiredAt || !request.preparedKey) {
      throw new ActionError("EMAIL_CONTENT_EXPIRED", { key: "Server.mailOutbound.retired" });
    }
    const prepared = await readPreparedEmail(request.preparedKey);
    if (prepared.intent !== intent) {
      throw new ActionError("EMAIL_REQUEST_CONFLICT", { key: "Server.mailOutbound.conflict" });
    }
    const message = request.messageId ? await readOutboundMessage({ messageId: request.messageId }) : null;
    if (!message) {
      throw new ActionError("EMAIL_CONTENT_EXPIRED", { key: "Server.mailOutbound.retired" });
    }
    return { disposition: "replayed", receipt: emailReceipt(message) };
  }

  async function readEmailRequest(command: EmailRequestKey) {
    return await dependencies.repo.findRequest(command).catch(emailStorageFailure);
  }

  async function readOutboundMessage({ messageId }: { messageId: string }) {
    return await dependencies.repo.findMessage({ messageId }).catch(emailStorageFailure);
  }

  async function resolveUserRecipient(userId: string) {
    const address = await dependencies.identities.verifiedRecipient({ userId }).catch(emailStorageFailure);
    if (!address || !emailString().safeParse(address).success) {
      throw new ActionError("EMAIL_RECIPIENT_NOT_FOUND", { key: "Server.mailOutbound.notFound" });
    }
    return { address: normalizeEmail(address), userId };
  }

  function supportBuilder({ recipient, subject, text, replyToken, headers }: { recipient: string; subject: string; text: string; replyToken: string; headers: Record<string, string> }): PreparedEmail["builder"] {
    const config = dependencies.config;
    const replyTo = config.replyTo ? buildSupportReplyAddress({ baseAddress: config.replyTo, token: replyToken }) : null;
    if (!config.from || !replyTo || !emailString().safeParse(replyTo).success) {
      throw new ActionError("EMAIL_SUPPORT_NOT_READY", { key: "Server.mailOutbound.unavailable" });
    }
    return { to: recipient, from: config.fromName ? { email: config.from, name: config.fromName } : config.from, subject, text, replyTo, headers };
  }

  function assertFreshCommand(command: EmailCommand) {
    const requestedAt = Date.parse(command.requestedAt);
    const now = dependencies.now().getTime();
    if (!Number.isFinite(requestedAt) || requestedAt < now - EMAIL_REQUEST_WINDOW_MS || requestedAt > now + EMAIL_REQUEST_FUTURE_TOLERANCE_MS) {
      throw new ActionError("EMAIL_REQUEST_EXPIRED", { key: "Server.mailOutbound.expired" });
    }
  }

  function parseCommand<TSchema extends z.ZodType>({ schema, input }: { schema: TSchema; input: unknown }): z.output<TSchema> {
    const parsed = schema.safeParse(input);
    if (!parsed.success) {
      throw new ActionError("EMAIL_INPUT_INVALID", { key: "Server.mailOutbound.invalid" });
    }
    return parsed.data;
  }

  function canonicalIntent(value: unknown): string {
    return JSON.stringify(value, (_key, item: unknown) => item && typeof item === "object" && !Array.isArray(item)
      ? Object.fromEntries(Object.entries(item).sort(([left], [right]) => left.localeCompare(right))) : item);
  }

  interface PreparedEmail {
    schemaVersion: 1;
    intent: string;
    builder: PreparedEmailMessage;
    text: string;
    subject: string;
  }
  interface PersistEmailInput {
    command: EmailCommand; intent: string; commandKind: "contact" | "reply" | "transactional"; purpose: "support" | "transactional";
    activityType: "support-contact" | "support-reply" | TransactionalEmailInput["payload"]["template"];
    builder: PreparedEmail["builder"]; userId: string | null; replyToken: string | null; conversationId: string | null;
    inReplyTo: string | null; references: string[]; contentExpiresAt: Date;
  }
}

/** @aiPurpose Redacts the recipient in activity metadata. @aiUsage Never use the original mailbox as a log field. */
export function maskEmailRecipient(address: string): string {
  const at = address.lastIndexOf("@");
  if (at < 1) {
    return "***";
  }
  const domain = address.slice(at + 1).split(".").map((part) => `${part[0] ?? "*"}***`).join(".");
  return `${address[0]}***@${domain}`;
}

/** @aiPurpose Builds bounded RFC-only threading headers. @aiUsage Provider IDs must never enter this function as RFC identities. */
export function replyHeaders({ rfcMessageId, references }: { rfcMessageId: string | null; references: string[] }): Record<string, string> {
  const valid = (value: string) => /^<[^<>\s\r\n]+@[^<>\s\r\n]+>$/.test(value) && new TextEncoder().encode(value).byteLength <= 998;
  const ids = [...new Set([...references, ...(rfcMessageId ? [rfcMessageId] : [])].filter(valid))];
  while (new TextEncoder().encode(ids.join(" ")).byteLength > 2048) {
    ids.shift();
  }
  return { ...(rfcMessageId && valid(rfcMessageId) ? { "In-Reply-To": rfcMessageId } : {}), ...(ids.length ? { References: ids.join(" ") } : {}) };
}
