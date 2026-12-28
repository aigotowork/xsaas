/** @aiPurpose Project bounded feedback request and ISO response contracts for administration operations. */
import { DEFAULT_ADMIN_TABLE_PAGE_SIZE, EMAIL_MAX_LENGTH, MAX_ADMIN_TABLE_PAGE_SIZE } from "@xsaas/app/config/constants.ts";
import { LOCALES } from "@xsaas/app/config/i18n/config.ts";
import { maxString, z } from "@xsaas/saas-server/contracts/validation.ts";
import { integerQueryField, isoDateSchema, nullableIsoDateSchema } from "@xsaas/saas-server/modules/api/schemas/common.schema.ts";
import { contactFeedbackSchema, getFeedbackContactSchema, listFeedbackContactsSchema, feedbackHandlingSchema, feedbackIdSchema, listFeedbackSchema, FEEDBACK_EXCERPT_LENGTH, FEEDBACK_MAX_PAGE, FEEDBACK_MESSAGE_MAX_LENGTH, FEEDBACK_SOURCE_PATH_MAX_LENGTH } from "@xsaas/saas-server/modules/communications/schemas/feedback.schema.ts";
import { idField } from "@xsaas/saas-server/contracts/schemas/fields.ts";
import { emailLookupSchema } from "@xsaas/saas-server/modules/api/schemas/email.schema.ts";
import { notificationPublicationSchema } from "@xsaas/saas-server/modules/api/schemas/notifications.schema.ts";

export const adminFeedbackIdParamSchema = feedbackIdSchema;
export const adminFeedbackHandlingBodySchema = feedbackHandlingSchema.omit({ "feedbackId": true });
export const adminFeedbackListQuerySchema = z.strictObject({
  ...listFeedbackSchema.shape,
  page: integerQueryField({ min: 1, max: FEEDBACK_MAX_PAGE, fallback: 1 }),
  pageSize: integerQueryField({ min: 1, max: MAX_ADMIN_TABLE_PAGE_SIZE, fallback: DEFAULT_ADMIN_TABLE_PAGE_SIZE }),
});

export const adminFeedbackSummarySchema = z.object({
  id: idField(),
  source: z.enum(["web_form", "public_api"]),
  state: z.enum(["new", "handled"]),
  userId: idField().nullable(),
  hasContactEmail: z.boolean(),
  excerpt: maxString(FEEDBACK_EXCERPT_LENGTH),
  createdAt: isoDateSchema,
});

export const adminFeedbackDetailSchema = z.object({
  ...adminFeedbackSummarySchema.shape,
  message: maxString(FEEDBACK_MESSAGE_MAX_LENGTH),
  contactEmail: (maxString(EMAIL_MAX_LENGTH)).nullable(),
  sourcePath: (maxString(FEEDBACK_SOURCE_PATH_MAX_LENGTH)).nullable(),
  locale: z.enum(LOCALES),
  revision: z.number(),
  handledAt: nullableIsoDateSchema,
  handledByUserId: idField().nullable(),
  contactOptions: z.object({
    email: z.object({ available: z.boolean(), reason: z.literal("feedback_email_missing").nullable() }),
    notification: z.object({ available: z.boolean(), reason: z.literal("feedback_user_missing").nullable() }),
  }),
});

export const adminFeedbackContactBodySchema = contactFeedbackSchema.omit({ "feedbackId": true });
export const adminFeedbackContactParamSchema = getFeedbackContactSchema;
export const adminFeedbackContactsQuerySchema = z.strictObject({
  ...listFeedbackContactsSchema.omit({ "feedbackId": true }).shape,
  page: adminFeedbackListQuerySchema.shape.page,
  pageSize: adminFeedbackListQuerySchema.shape.pageSize,
});

export const adminFeedbackContactSchema = z.object({
  contactId: idField(), requestKey: maxString(36), actorUserId: idField(), createdAt: isoDateSchema,
  channel: z.enum(["email", "notification"]),
  acceptance: z.discriminatedUnion("state", [
    z.object({ state: z.literal("unconfirmed"), code: (maxString(255)).nullable() }),
    z.object({ state: z.literal("accepted"), targetId: idField() }),
    z.object({ state: z.literal("rejected"), code: maxString(255) }),
  ]),
  target: z.union([
    z.object({ state: z.literal("unavailable") }),
    z.object({ channel: z.literal("email"), result: emailLookupSchema }),
    z.object({ channel: z.literal("notification"), result: notificationPublicationSchema.nullable() }),
  ]),
});

export const adminFeedbackContactAttemptSchema = z.object({ ...adminFeedbackContactSchema.shape, replayed: z.boolean() });
export const adminFeedbackContactsPageSchema = z.object({
  entries: z.array(adminFeedbackContactSchema).max(MAX_ADMIN_TABLE_PAGE_SIZE),
  totalCount: z.number(), page: z.number(), pageSize: z.number(),
});

export const adminFeedbackPageSchema = z.object({
  entries: z.array(adminFeedbackSummarySchema).max(MAX_ADMIN_TABLE_PAGE_SIZE),
  totalCount: z.number(),
  page: z.number(),
  pageSize: z.number(),
});
