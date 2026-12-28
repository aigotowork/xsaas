/** @aiPurpose Validate the five native transactional email commands. */
import { maxString, trimmedString, z } from "@xsaas/saas-server/contracts/validation.ts";
import { BAN_REASON_MAX_LENGTH, NAME_MAX_LENGTH, EMAIL_MAX_LENGTH, TOKEN_MAX_LENGTH } from "@xsaas/app/config/constants.ts";
import { DEFAULT_LOCALE, LOCALES } from "@xsaas/app/config/i18n/config.ts";
import { EMAIL_TEMPLATE_TYPES } from "./contracts";

const nonEmptyString = z.string().min(1);
// Small primitive, safe to carry on the queue payload — the consumer has no
// request context, so it can't resolve locale itself (see renderTransactionalEmail).
const emailLocaleSchema = z.enum(LOCALES).prefault(DEFAULT_LOCALE);

const passwordResetEmailJobPayloadSchema = z.object({
  to: nonEmptyString.max(EMAIL_MAX_LENGTH),
  template: z.literal(EMAIL_TEMPLATE_TYPES.PASSWORD_RESET),
  locale: emailLocaleSchema,
  data: z.object({
    resetToken: nonEmptyString.max(TOKEN_MAX_LENGTH),
    username: nonEmptyString.max(NAME_MAX_LENGTH),
  }),
});

const emailVerificationJobPayloadSchema = z.object({
  to: nonEmptyString.max(EMAIL_MAX_LENGTH),
  template: z.literal(EMAIL_TEMPLATE_TYPES.EMAIL_VERIFICATION),
  locale: emailLocaleSchema,
  data: z.object({
    verificationToken: nonEmptyString.max(TOKEN_MAX_LENGTH),
    username: nonEmptyString.max(NAME_MAX_LENGTH),
  }),
});

const teamInvitationEmailJobPayloadSchema = z.object({
  to: nonEmptyString.max(EMAIL_MAX_LENGTH),
  template: z.literal(EMAIL_TEMPLATE_TYPES.TEAM_INVITATION),
  locale: emailLocaleSchema,
  data: z.object({
    invitationToken: nonEmptyString.max(TOKEN_MAX_LENGTH),
    inviterName: nonEmptyString.max(NAME_MAX_LENGTH),
    teamName: nonEmptyString.max(NAME_MAX_LENGTH),
  }),
});

// The two staff-initiated notices. Neither carries a `locale`: both are fixed English (see the
// justification beside their templates in `src/lib/email/outbound/templates.tsx`).
//
// Neither carries the staff-only internal reason either, and that is the whole guarantee: it is
// not filtered out on the way here, it has nowhere to go. Grep `internalReason` — nothing under
// `src/lib/email/outbound/templates.tsx` or this union mentions it.
const banNoticeEmailJobPayloadSchema = z.object({
  to: nonEmptyString.max(EMAIL_MAX_LENGTH),
  template: z.literal(EMAIL_TEMPLATE_TYPES.BAN_NOTICE),
  data: z.object({
    username: trimmedString({ min: 1, max: NAME_MAX_LENGTH }),
    // The staff-written message to the user. Absent = the notice carries no reason block.
    externalReason: (maxString(BAN_REASON_MAX_LENGTH)).optional(),
    // Whether any team subscription was cancelled, so the notice can say so.
    subscriptionCancelled: z.boolean().prefault(false),
  }),
});

const unbanNoticeEmailJobPayloadSchema = z.object({
  to: nonEmptyString.max(EMAIL_MAX_LENGTH),
  template: z.literal(EMAIL_TEMPLATE_TYPES.UNBAN_NOTICE),
  data: z.object({
    username: trimmedString({ min: 1, max: NAME_MAX_LENGTH }),
    externalReason: (maxString(BAN_REASON_MAX_LENGTH)).optional(),
    // Drives the one conditional line. Read from the latest `ban` event's stored count before
    // the unban writes anything.
    cancelledSubscriptionCount: z.number().prefault(0),
  }),
});

export const emailSendJobPayloadSchema = z.union([
  passwordResetEmailJobPayloadSchema,
  emailVerificationJobPayloadSchema,
  teamInvitationEmailJobPayloadSchema,
  banNoticeEmailJobPayloadSchema,
  unbanNoticeEmailJobPayloadSchema,
]);

export { EMAIL_TEMPLATE_TYPES } from "./contracts";
export type { EmailSendJobPayload } from "./contracts";
