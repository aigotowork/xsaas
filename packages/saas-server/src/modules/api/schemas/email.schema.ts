/** @aiPurpose Declares bounded private admin mail wire contracts using native domain schemas. */
import { timestampString, maxString, minMaxString, z } from "@xsaas/saas-server/contracts/validation.ts";
import { idField } from "@xsaas/saas-server/contracts/schemas/fields.ts";
import { emailActivityTypeSchema, emailDeliverySchema, emailRecipientSchema, emailSubmissionSchema, sendEmailSchema } from "@xsaas/saas-server/modules/communications/schemas/email.schema.ts";
import { EMAIL_BODY_MAX_BYTES, EMAIL_MAX_ATTACHMENTS, EMAIL_PAGE_MAX_SIZE, EMAIL_TEXT_MAX_LENGTH } from "@xsaas/saas-server/modules/email/constants.ts";
import { EMAIL_LOCAL_CHECK_KEYS, EMAIL_REMOTE_CHECK_KEYS } from "@xsaas/saas-server/modules/email/contracts.ts";

const time = maxString(40).check(timestampString());
const id = idField();
const nullableText = (maxString(512)).nullable();
const page = { cursor: ((maxString(512)).nullable()).prefault(null), limit: (maxString(2).transform(Number).pipe(z.number().int().min(1).max(EMAIL_PAGE_MAX_SIZE))).prefault("25") };
const command = { requestKey: id, requestedAt: time };

export const adminMailInboxQuerySchema = z.object({ ...page, attentionOnly: (z.enum(["true", "false"]).transform((value) => value === "true")).prefault("false") });
export const adminMailPageQuerySchema = z.object(page);
export const adminMailActivityQuerySchema = z.object({ ...page, type: emailActivityTypeSchema.nullable().prefault(null), submission: emailSubmissionSchema.nullable().prefault(null), delivery: emailDeliverySchema.nullable().prefault(null), createdAfter: time, createdBefore: time });
export const adminMailConversationParamSchema = z.object({ conversationId: id });
export const adminMailMessageParamSchema = z.object({ messageId: id });
export const adminMailRequestQuerySchema = z.object({ requestKey: id });
export const adminMailSendSchema = z.object({ ...command, recipient: emailRecipientSchema, content: sendEmailSchema.shape.content });
export const adminMailReplySchema = z.object({ ...command, inboundMessageId: id, text: minMaxString({ min: 1, max: EMAIL_TEXT_MAX_LENGTH }) });
export const adminMailRetrySchema = z.object({ kind: z.enum(["parse", "send"]) });

export const emailReceiptSchema = z.object({ messageId: id, conversationId: id.nullable(), acceptedAt: time, submission: emailSubmissionSchema, delivery: emailDeliverySchema,
  queue: z.enum(["pending", "dispatched"]), providerMessageId: id.nullable(), failureCode: nullableText });
export const emailAdmissionSchema = z.object({ disposition: z.enum(["created", "replayed"]), receipt: emailReceiptSchema });
export const emailLookupSchema = z.discriminatedUnion("state", [
  z.object({ state: z.literal("found"), receipt: emailReceiptSchema }),
  z.object({ state: z.literal("retired"), messageId: id, conversationId: id.nullable(), acceptedAt: time, retiredAt: time }),
  z.object({ state: z.literal("not-found") }),
]);
const inboxItem = z.object({ conversationId: id, latestMessageId: id, subject: nullableText, externalAddress: nullableText, lastActivityAt: time, needsAttention: z.boolean() });
const attachment = z.object({ id, filename: nullableText, contentType: maxString(255), bytes: z.number(), disposition: z.enum(["attachment", "inline"]), contentId: (maxString(998)).nullable() });
export const emailMessageViewSchema = z.object({ messageId: id, conversationId: id, direction: z.enum(["inbound", "outbound"]), receivedAt: time.nullable(), subject: nullableText,
  envelopeFrom: nullableText, envelopeTo: nullableText, headerFrom: nullableText, replyAddress: nullableText, recipientAddress: nullableText, matchedUserId: id.nullable(),
  source: z.object({ kind: id, id }).nullable(), bodyState: z.enum(["pending", "ready", "parse-failed", "purging", "expired"]), text: (maxString(EMAIL_BODY_MAX_BYTES)).nullable(),
  attachments: z.array(attachment).max(EMAIL_MAX_ATTACHMENTS), receipt: emailReceiptSchema.nullable() });
export const emailInboxPageSchema = z.object({ items: z.array(inboxItem).max(EMAIL_PAGE_MAX_SIZE), nextCursor: (maxString(512)).nullable() });
export const emailConversationPageSchema = z.object({ items: z.array(emailMessageViewSchema).max(EMAIL_PAGE_MAX_SIZE), nextCursor: (maxString(512)).nullable() });
const activityItem = z.object({ type: emailActivityTypeSchema, createdAt: time, maskedRecipient: maxString(255), receipt: emailReceiptSchema });
export const emailActivityPageSchema = z.object({ items: z.array(activityItem).max(EMAIL_PAGE_MAX_SIZE), nextCursor: (maxString(512)).nullable() });
const attempt = z.object({ attemptNo: z.number(), startedAt: time, finishedAt: time.nullable(), outcome: z.enum(["sending", "accepted", "not-accepted", "unknown"]), providerMessageId: id.nullable(), failureCode: nullableText });
export const emailAttemptsSchema = z.object({ items: z.array(attempt).max(5) });
export const emailRetryResultSchema = z.object({ state: z.enum(["scheduled", "refused"]), reason: nullableText });
export const emailDeleteResultSchema = z.object({ state: z.enum(["purging", "expired"]) });
export const emailDiagnosticSchema = z.object({ mode: z.enum(["local-simulation", "remote-capable"]),
  localChecks: z.array(z.object({ key: z.enum(EMAIL_LOCAL_CHECK_KEYS), state: z.enum(["present", "missing", "invalid"]) })).max(10),
  remoteChecks: z.array(z.object({ key: z.enum(EMAIL_REMOTE_CHECK_KEYS), state: z.enum(["unverified", "verified", "failed"]), checkedAt: time.nullable() })).max(10),
  failures: z.object({ parse: z.number(), notAccepted: z.number(), unknown: z.number() }), providerConsoleUrl: maxString(1024) });
