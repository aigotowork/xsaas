/** @aiPurpose Bound administrator inbox inspection using notification paging rules. */
import { z } from "@xsaas/saas-server/contracts/validation.ts";
import { idField } from "@xsaas/saas-server/contracts/schemas/fields.ts";
import { NOTIFICATION_PAGE_LIMITS } from "@xsaas/saas-server/modules/communications/schemas/notification.schema.ts";
import { databaseQueryTimestamp, optionalDatabaseParameter } from "../query-input";

export const notificationInboxInput = { id: "notification-inbox", order: 60, parameters: z.strictObject({
  userId: idField(),
  unreadOnly: optionalDatabaseParameter(z.enum(["true", "false"]).transform((value) => value === "true")),
  beforeAt: optionalDatabaseParameter(databaseQueryTimestamp).meta({ control: "datetime" }),
  beforeId: optionalDatabaseParameter(idField()),
  limit: optionalDatabaseParameter(z.string().max(3).regex(/^\d+$/).transform(Number).pipe(z.number().int().min(NOTIFICATION_PAGE_LIMITS.min).max(NOTIFICATION_PAGE_LIMITS.max)))
    .meta({ control: "number", minimum: NOTIFICATION_PAGE_LIMITS.min, maximum: NOTIFICATION_PAGE_LIMITS.max, defaultValue: String(NOTIFICATION_PAGE_LIMITS.default) }),
}).refine((input) => (input.beforeAt === undefined) === (input.beforeId === undefined)) };

export const databaseQueryInputs = [notificationInboxInput];
