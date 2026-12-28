/** @aiPurpose Compose notification HTTP queries from shared bounded data schemas. */
import { z } from "@xsaas/saas-server/contracts/validation.ts";
import { NOTIFICATION_PAGE_LIMITS, notificationPageSchema, notificationRecipientsSchema, notificationPublicationSchema } from "@xsaas/saas-server/modules/communications/schemas/notification.schema.ts";
import { integerQueryField } from "./common.schema.ts";

export { notificationPublicationSchema, adminNotificationResponseSchema, adminNotificationListResponseSchema, adminNotificationPreviewResponseSchema } from "@xsaas/saas-server/modules/communications/schemas/notification.schema.ts";

/** @aiPurpose Accept HTTP string limits and MCP numeric limits with native bounds. @aiUsage Admin list queries only. */
export const adminNotificationQuerySchema = z.strictObject({
  ...notificationPageSchema.shape,
  limit: integerQueryField({ min: NOTIFICATION_PAGE_LIMITS.min, max: NOTIFICATION_PAGE_LIMITS.max, fallback: NOTIFICATION_PAGE_LIMITS.default }),
});
export const adminNotificationPreviewSchema = z.strictObject({ recipients: notificationRecipientsSchema });
export const adminNotificationFindResponseSchema = notificationPublicationSchema.nullable();
