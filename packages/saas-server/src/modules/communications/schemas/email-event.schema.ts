/** @aiPurpose Bounds Cloudflare email lifecycle observations before they enter private storage. */
import { ID_MAX_LENGTH } from "@xsaas/app/config/constants.ts";
import { idField } from "@xsaas/saas-server/contracts/schemas/fields.ts";
import { timestampString, minMaxString, z } from "@xsaas/saas-server/contracts/validation.ts";

const eventType = z.enum(["delivered", "deferred", "bounced", "failed", "rejected", "complained"]);
const reasonCode = (minMaxString({ min: 1, max: 128 })).nullable();

/** @aiPurpose Validates a normalized trusted-queue event. @aiUsage HTTP callers cannot claim the queue's authority. */
export const emailProviderEventSchema = z.object({
  accountId: idField(),
  subscriptionId: idField(),
  domain: minMaxString({ min: 1, max: ID_MAX_LENGTH }),
  schemaVersion: z.literal(1),
  eventId: idField(),
  providerMessageId: idField(),
  recipient: minMaxString({ min: 1, max: ID_MAX_LENGTH }),
  occurredAt: minMaxString({ min: 1, max: 40 }).check(timestampString()),
  type: eventType,
  terminal: z.boolean(),
  reasonCode,
});

/** @aiPurpose Reads only documented fields from the Cloudflare queue envelope. @aiUsage Unknown schema versions are refused before projection. */
export const emailSendingQueueEventSchema = z.object({
  type: minMaxString({ min: 1, max: 128 }),
  source: z.object({ type: z.literal("email.sending"), domain: minMaxString({ min: 1, max: ID_MAX_LENGTH }) }),
  payload: z.object({
    eventId: idField(),
    messageId: idField(),
    recipient: minMaxString({ min: 1, max: ID_MAX_LENGTH }),
    terminal: z.boolean(),
    delivery: z.object({ status: eventType }),
    failure: (z.object({ reason: minMaxString({ min: 1, max: 128 }) })).optional(),
    rejection: (z.object({ reason: minMaxString({ min: 1, max: 128 }) })).optional(),
    bounce: (z.object({ classification: minMaxString({ min: 1, max: 128 }) })).optional(),
  }),
  metadata: z.object({
    accountId: idField(),
    eventSubscriptionId: idField(),
    eventSchemaVersion: z.literal(1),
    eventTimestamp: minMaxString({ min: 1, max: 40 }).check(timestampString()),
  }),
});
