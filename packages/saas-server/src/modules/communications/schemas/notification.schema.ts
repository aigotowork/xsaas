/** @aiPurpose Bound notification commands and inbox pagination for server and form consumers. */
import { LOCALES } from "@xsaas/app/config/i18n/config.ts";
import { idField } from "@xsaas/saas-server/contracts/schemas/fields.ts";
import { timestampString, encodeValidationMessage, minMaxString, trimmedString, z, validationKey } from "@xsaas/saas-server/contracts/validation.ts";

export const NOTIFICATION_PAGE_LIMITS = { min: 1, max: 100, default: 20 } as const;

const timestamp = minMaxString({ min: 20, max: 30 }).check(timestampString({ error: validationKey("invalidDate") }));
const plainText = ({ max }: { max: number }) => z.string().transform((value) => value.replace(/\r\n?/g, "\n").trim()).pipe(z.string().min(1, validationKey("required")).max(max, encodeValidationMessage("maxLength", { max })).refine((value) => !/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f]/u.test(value), validationKey("invalidString")));

export const notificationRecipientsSchema = z.discriminatedUnion("type", [
  z.strictObject({ type: z.literal("user", validationKey("invalidString")), userId: idField() }, validationKey("invalidObject")),
  z.strictObject({ type: z.literal("team", validationKey("invalidString")), teamId: idField() }, validationKey("invalidObject")),
  z.strictObject({ type: z.literal("all-users", validationKey("invalidString")) }, validationKey("invalidObject")),
], validationKey("invalidObject"));

export const notificationContentSchema = z.strictObject({
  sourceLocale: z.enum(LOCALES, validationKey("invalidString")),
  variants: z.array(z.strictObject({
    locale: z.enum(LOCALES, validationKey("invalidString")), title: plainText({ max: 160 }), body: plainText({ max: 8_000 }),
  }, validationKey("invalidObject")), validationKey("invalidObject")).min(1, validationKey("required")).max(LOCALES.length, encodeValidationMessage("maxLength", { max: LOCALES.length })),
  target: (trimmedString({ min: 1, max: 1_024 })).optional(),
}, validationKey("invalidObject"));

/** @aiPurpose Validate the one administrator publication command. @aiUsage Share between forms and the authenticated service; preserve requestedAt on retries. */
export const notificationCommandSchema = z.strictObject({
  requestKey: idField(),
  requestedAt: timestamp,
  recipients: notificationRecipientsSchema,
  category: z.enum(["system", "account", "team"], validationKey("invalidString")),
  content: notificationContentSchema,
  expiresAt: timestamp.optional(),
}, validationKey("invalidObject"));

export const notificationPageSchema = z.strictObject({
  limit: (z.number().int(validationKey("invalidNumber")).min(NOTIFICATION_PAGE_LIMITS.min, validationKey("invalidNumber")).max(NOTIFICATION_PAGE_LIMITS.max, validationKey("invalidNumber"))).prefault(NOTIFICATION_PAGE_LIMITS.default),
  cursor: (minMaxString({ min: 1, max: 512 })).optional(),
}, validationKey("invalidObject"));
export const myNotificationsSchema = z.strictObject({
  ...notificationPageSchema.shape,
  locale: z.enum(LOCALES, validationKey("invalidString")),
  unreadOnly: z.boolean().prefault(false),
}, validationKey("invalidObject"));
export const notificationIdSchema = z.strictObject({ notificationId: idField() }, validationKey("invalidObject"));
export const notificationRequestKeySchema = z.strictObject({ requestKey: idField() }, validationKey("invalidObject"));
export type NotificationCommandInput = z.output<typeof notificationCommandSchema>;

const outputTimestamp = z.string().check(timestampString());

export const notificationPublicationSchema = z.object({
  notificationId: idField(),
  status: z.literal("completed"),
  publishedAt: outputTimestamp,
  expiresAt: outputTimestamp,
  recipientCount: z.number(),
});

export const adminNotificationResponseSchema = z.object({
  ...notificationPublicationSchema.shape,
  sourceNamespace: z.string(),
  requestKey: notificationCommandSchema.shape.requestKey,
  requestedAt: outputTimestamp,
  recipients: notificationRecipientsSchema,
  category: notificationCommandSchema.shape.category,
  content: notificationContentSchema,
  explicitExpiresAt: outputTimestamp.nullable(),
  actorUserId: idField().nullable(),
  feedbackId: idField().nullable(),
  contactId: idField().nullable(),
});

export const adminNotificationListResponseSchema = z.object({
  items: z.array(adminNotificationResponseSchema),
  nextCursor: z.string().nullable(),
});

export const adminNotificationPreviewResponseSchema = z.object({
  observedAt: outputTimestamp,
  eligibleCount: z.number(),
  countIsLowerBound: z.boolean(),
  capacityExceeded: z.boolean(),
});
