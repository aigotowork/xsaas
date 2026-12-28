/** @aiPurpose Bounds email commands and administrative queries at their shared boundary. */
import { timestampString, emailString, maxString, minMaxString, z, validationKey } from "@xsaas/saas-server/contracts/validation.ts";
import { EMAIL_MAX_LENGTH } from "@xsaas/app/config/constants.ts";
import { idField } from "@xsaas/saas-server/contracts/schemas/fields.ts";
import { EMAIL_PAGE_MAX_SIZE, EMAIL_SUBJECT_MAX_LENGTH, EMAIL_TEXT_MAX_LENGTH } from "@xsaas/saas-server/modules/email/constants.ts";

const timestamp = maxString(40).check(timestampString({ error: validationKey("invalidDate") }));
const command = {
  source: z.object({ kind: idField(), id: idField() }),
  requestKey: idField(),
  requestedAt: timestamp,
};

export const emailRecipientSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("user"), userId: idField() }),
  z.object({ kind: z.literal("external"), address: emailString() }),
]);
const emailContentSchema = z.object({
  subject: minMaxString({ min: 1, max: EMAIL_SUBJECT_MAX_LENGTH }).refine((value) => !/[\r\n]/.test(value), validationKey("invalidString")),
  text: minMaxString({ min: 1, max: EMAIL_TEXT_MAX_LENGTH }),
});
export const sendEmailSchema = z.object({ ...command, recipient: emailRecipientSchema, content: emailContentSchema });
export const replyToEmailSchema = z.object({ ...command, inboundMessageId: idField(), text: minMaxString({ min: 1, max: EMAIL_TEXT_MAX_LENGTH }) });
export const emailRequestKeySchema = z.object({ source: command.source, requestKey: command.requestKey });
export const emailMessageIdSchema = z.object({ messageId: idField() });
export const emailSubmissionSchema = z.enum(["pending", "sending", "accepted", "not-accepted", "unknown", "simulated"]);
export const emailDeliverySchema = z.enum(["unobserved", "deferred", "delivered", "bounced", "failed", "rejected", "conflicting"]);
export const emailActivityTypeSchema = z.enum(["email-verification", "password-reset", "team-invitation", "ban-notice", "unban-notice", "support-contact", "support-reply"]);
export const emailActivitySchema = z.object({
  cursor: (maxString(512)).nullable(),
  limit: z.number().int().min(1).max(EMAIL_PAGE_MAX_SIZE),
  type: emailActivityTypeSchema.nullable(),
  submission: emailSubmissionSchema.nullable(),
  delivery: emailDeliverySchema.nullable(),
  createdAfter: timestamp,
  createdBefore: timestamp,
});
export const emailDraftSchema = z.object({
  requestKey: command.requestKey,
  requestedAt: timestamp,
  recipient: (z.discriminatedUnion("kind", [
    z.object({ kind: z.literal("user"), userId: idField() }),
    z.object({ kind: z.literal("external"), address: maxString(EMAIL_MAX_LENGTH) }),
  ])).nullable(),
  content: z.object({ subject: maxString(EMAIL_SUBJECT_MAX_LENGTH), text: maxString(EMAIL_TEXT_MAX_LENGTH) }),
  inboundMessageId: idField().nullable(),
});
export const composeEmailSchema = emailDraftSchema.refine((input) => input.content.text.length > 0 && (input.inboundMessageId !== null || (input.recipient !== null && input.content.subject.length > 0 && !/[\r\n]/.test(input.content.subject) && emailRecipientSchema.safeParse(input.recipient).success)), validationKey("invalidObject"));
export const recoverEmailSchema = z.object({ requestKey: command.requestKey });
export type ComposeEmailInput = z.output<typeof composeEmailSchema>;
