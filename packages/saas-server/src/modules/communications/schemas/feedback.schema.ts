/** @aiPurpose Bound feedback commands and reject caller-supplied identities or channel targets. */
import { DEFAULT_ADMIN_TABLE_PAGE_SIZE, EMAIL_MAX_LENGTH } from "@xsaas/app/config/constants.ts";
import { LOCALES } from "@xsaas/app/config/i18n/config.ts";
import { emailString, maxString, minMaxString, normalizeEmail, z, validationKey } from "@xsaas/saas-server/contracts/validation.ts";
import { captchaSchema } from "@xsaas/saas-server/modules/identity/schemas/authentication/captcha.schema.ts";
import { adminTablePaginationFields, idField } from "@xsaas/saas-server/contracts/schemas/fields.ts";
import { sendEmailSchema } from "@xsaas/saas-server/modules/communications/schemas/email.schema.ts";
import { notificationContentSchema } from "@xsaas/saas-server/modules/communications/schemas/notification.schema.ts";

export const FEEDBACK_EXCERPT_LENGTH = 160;
export const FEEDBACK_MESSAGE_MAX_LENGTH = 4_000;
export const FEEDBACK_CONTACT_TITLE_MAX_LENGTH = 160;
export const FEEDBACK_SOURCE_PATH_MAX_LENGTH = 512;
export const FEEDBACK_JSON_MAX_BYTES = 32 * 1_024;
export const FEEDBACK_MAX_PAGE = 100_000;
const UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const feedbackSubmissionKeySchema = minMaxString({ min: 36, max: 36 }).regex(UUID_V4, validationKey("invalidString"));

const feedbackContactTextSchema = z.string().transform((value) => value.replace(/\r\n?/g, "\n").trim()).pipe(z.string().min(1, validationKey("required")).max(FEEDBACK_MESSAGE_MAX_LENGTH, validationKey("invalidString")));

const feedbackContactTitleSchema = feedbackContactTextSchema.pipe(z.string().max(FEEDBACK_CONTACT_TITLE_MAX_LENGTH, validationKey("invalidString")));

export const feedbackContactDraftSchema = z.strictObject({
  subject: feedbackContactTitleSchema,
  text: feedbackContactTextSchema,
}, validationKey("invalidObject"));

const feedbackContactCommandSchema = z.discriminatedUnion("channel", [
  z.strictObject({ channel: z.literal("email"), content: z.strictObject({
    subject: sendEmailSchema.shape.content.shape.subject.max(200, validationKey("invalidString")),
    text: feedbackContactTextSchema,
  }, validationKey("invalidObject")) }, validationKey("invalidObject")),
  z.strictObject({ channel: z.literal("notification"), content: z.strictObject({
    sourceLocale: notificationContentSchema.shape.sourceLocale,
    variants: z.array(z.strictObject({
      locale: z.enum(LOCALES, validationKey("invalidString")),
      title: feedbackContactTitleSchema,
      body: feedbackContactTextSchema,
    }, validationKey("invalidObject"))).min(1).max(LOCALES.length),
  }, validationKey("invalidObject")) }, validationKey("invalidObject")),
], validationKey("invalidObject"));

export const contactFeedbackSchema = z.strictObject({
  feedbackId: idField(),
  requestKey: feedbackSubmissionKeySchema,
  command: feedbackContactCommandSchema,
}, validationKey("invalidObject"));

export const getFeedbackContactSchema = z.strictObject({
  feedbackId: idField(),
  requestKey: feedbackSubmissionKeySchema,
}, validationKey("invalidObject"));

export const listFeedbackContactsSchema = z.strictObject({
  feedbackId: idField(),
  ...adminTablePaginationFields,
  page: (z.number().int().min(1).max(FEEDBACK_MAX_PAGE)).prefault(1),
  pageSize: (adminTablePaginationFields.pageSize.unwrap().int()).prefault(DEFAULT_ADMIN_TABLE_PAGE_SIZE),
}, validationKey("invalidObject"));

const feedbackContentFields = {
  message: z.string().transform((value) => value.replace(/\r\n?/g, "\n").trim()).pipe(z.string().min(1, validationKey("required")).max(FEEDBACK_MESSAGE_MAX_LENGTH, validationKey("invalidString"))),
  contactEmail: ((maxString(EMAIL_MAX_LENGTH).transform(normalizeEmail).transform((value) => value === "" ? null : value).pipe(emailString().nullable())).nullable()).prefault(null),
  sourcePath: ((maxString(FEEDBACK_SOURCE_PATH_MAX_LENGTH).refine((value) => /^\/(?!\/)[^?#\\\p{Cc}]*$/u.test(value), validationKey("invalidString"))).nullable()).prefault(null),
  locale: z.enum(LOCALES, validationKey("invalidString")),
  captchaToken: captchaSchema,
};

export const submitFeedbackSchema = z.strictObject({
  submissionKey: feedbackSubmissionKeySchema,
  ...feedbackContentFields,
}, validationKey("invalidObject"));

// The key belongs only in Idempotency-Key on the JSON endpoint.
export const publicFeedbackBodySchema = z.strictObject({
  ...feedbackContentFields,
  locale: feedbackContentFields.locale.optional(),
}, validationKey("invalidObject"));

export const listFeedbackSchema = z.strictObject({
  ...adminTablePaginationFields,
  page: (z.number().int().min(1).max(FEEDBACK_MAX_PAGE)).prefault(1),
  pageSize: (adminTablePaginationFields.pageSize.unwrap().int()).prefault(DEFAULT_ADMIN_TABLE_PAGE_SIZE),
  state: z.enum(["new", "handled"]).optional(),
  source: z.enum(["web_form", "public_api"]).optional(),
});

export const feedbackIdSchema = z.strictObject({ feedbackId: idField() });

export const feedbackHandlingSchema = z.strictObject({
  feedbackId: idField(),
  expectedRevision: z.number().int().min(0).max(Number.MAX_SAFE_INTEGER),
  state: z.enum(["new", "handled"]),
});

export type SubmitFeedbackInput = z.output<typeof submitFeedbackSchema>;
export type FeedbackFormInput = z.input<typeof submitFeedbackSchema>;
export type ContactFeedbackInput = z.output<typeof contactFeedbackSchema>;
export type FeedbackContactDraftInput = z.output<typeof feedbackContactDraftSchema>;
