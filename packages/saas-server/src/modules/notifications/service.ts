/** @aiPurpose Compose notification policy from explicit capabilities without importing runtime adapters. */
import "server-only";
import { z } from "@xsaas/saas-server/contracts/validation.ts";
import { notificationIdSchema, notificationPageSchema, notificationRecipientsSchema, notificationRequestKeySchema } from "@xsaas/saas-server/modules/communications/schemas/notification.schema.ts";
import type { NotificationService, NotificationServiceDependencies } from "./contracts";
import type { AdminNotification, Publication } from "./model/index";
import type { NotificationPublicationRequest, NotificationPublishResult } from "@xsaas/saas-server/modules/notifications/repository/index.ts";
import { notificationRepoCall } from "./repository";
import { createNotificationInbox } from "./inbox";
import { normalizeNotificationCommand, notificationError, parseNotificationInput, readNotificationCursor, writeNotificationCursor } from "./rules";
import { NOTIFICATION_MAX_LIFETIME_MS, NOTIFICATION_RECIPIENT_LIMIT, NOTIFICATION_REQUEST_WINDOW_MS } from "./policy/index";

/** @aiPurpose Create notification capabilities with explicit storage, identity and time. @aiUsage The application owns collaborator lifetimes and supplies only the needed capability to consumers. */
export function createNotificationService({ repo, access, now }: NotificationServiceDependencies): NotificationService {
  return {
    admin: {
      async send(command) {
        const actorUserId = await access.requireAdmin("admin:write");
        return publish({ command, sourceNamespace: "admin", actorUserId, feedbackId: null, contactId: null });
      },
      async previewRecipients(input) {
        await access.requireAdmin("admin:read");
        const recipients = parseNotificationInput({ schema: notificationRecipientsSchema, input: input.recipients });
        const observedAt = now();
        const eligibleCount = await notificationRepoCall(() => repo.countRecipients({ recipients, now: observedAt }));
        const capacityExceeded = eligibleCount > NOTIFICATION_RECIPIENT_LIMIT;
        return {
          observedAt: observedAt.toISOString(), eligibleCount,
          countIsLowerBound: capacityExceeded, capacityExceeded,
        };
      },
      async findByRequest(input) {
        await access.requireAdmin("admin:read");
        const { requestKey } = parseNotificationInput({ schema: notificationRequestKeySchema, input });
        const record = await notificationRepoCall(() => repo.findByRequest({ sourceNamespace: "admin", requestKey }));
        return record ? publicationResult(record) : null;
      },
      async list(input = {}) {
        const actorId = await access.requireAdmin("admin:read");
        const { limit, cursor } = parseNotificationInput({ schema: notificationPageSchema, input });
        const boundary = readNotificationCursor({ cursor, owner: actorId, filter: "admin" });
        const records = await notificationRepoCall(() => repo.listPublications({ limit: limit + 1, boundary }));
        const items = records.slice(0, limit);
        const last = items.at(-1);
        return { items, nextCursor: records.length > limit && last
          ? writeNotificationCursor({ owner: actorId, filter: "admin", at: Date.parse(last.publishedAt), id: last.notificationId }) : null };
      },
      async inspect(input) {
        await access.requireAdmin("admin:read");
        const { notificationId } = parseNotificationInput({ schema: notificationIdSchema, input });
        const record = await notificationRepoCall(() => repo.inspectPublication({ notificationId }));
        if (!record) {
          throw notificationError("notification_not_found");
        }
        return record;
      },
    },
    inbox: createNotificationInbox({ repo, access, now }),
    publisher: {
      async publishUserNotification(input) {
        if (input.category !== "account" || "target" in input.content || !input.feedbackContext
          || input.requestKey !== input.feedbackContext.contactId) {
          throw notificationError("notification_invalid_input");
        }
        const feedbackContext = parseNotificationInput({
          schema: z.strictObject({ feedbackId: notificationRequestKeySchema.shape.requestKey, contactId: notificationRequestKeySchema.shape.requestKey }),
          input: input.feedbackContext,
        });
        return publish({
          command: { requestKey: input.requestKey, requestedAt: input.requestedAt, recipients: { type: "user", userId: input.userId },
            category: "account", content: input.content, ...(input.expiresAt ? { expiresAt: input.expiresAt } : {}) },
          sourceNamespace: "feedback-contact", actorUserId: null, ...feedbackContext,
        });
      },
      async getNotificationByRequest(input) {
        const { requestKey } = parseNotificationInput({ schema: notificationRequestKeySchema, input });
        const record = await notificationRepoCall(() => repo.findByRequest({ sourceNamespace: "feedback-contact", requestKey }));
        return record ? publicationResult(record) : null;
      },
    },
    maintenance: {
      cleanupExpired() {
        return notificationRepoCall(() => repo.cleanupExpired({ now: now() }));
      },
    },
  };

  async function publish(input: NotificationPublicationRequest): Promise<Publication> {
    const command = normalizeNotificationCommand(input.command);
    const request = { ...input, command };
    const key = { sourceNamespace: input.sourceNamespace, requestKey: command.requestKey };
    const existing = await notificationRepoCall(() => repo.findByRequest(key));
    if (existing) {
      return replay({ record: existing, request });
    }
    const publishedAt = now();
    const requestedAt = new Date(command.requestedAt);
    if (requestedAt > publishedAt || publishedAt.getTime() > requestedAt.getTime() + NOTIFICATION_REQUEST_WINDOW_MS) {
      throw notificationError("notification_request_expired");
    }
    const expiresAt = command.expiresAt ? new Date(command.expiresAt) : new Date(publishedAt.getTime() + NOTIFICATION_MAX_LIFETIME_MS);
    if (expiresAt <= publishedAt || expiresAt.getTime() > publishedAt.getTime() + NOTIFICATION_MAX_LIFETIME_MS) {
      throw notificationError("notification_invalid_input");
    }
    let result: NotificationPublishResult | undefined;
    try {
      result = await repo.publishAtomically({ request, now: publishedAt, expiresAt });
    } catch {
      // A lost response may follow a commit. Resolve the original key before reporting an unavailable result.
    }
    const published = await notificationRepoCall(() => repo.findByRequest(key));
    if (!published) {
      throw notificationError(result?.status === "rejected" ? result.code : "notification_temporarily_unavailable");
    }
    return replay({ record: published, request });
  }
}

function replay({ record, request }: { record: AdminNotification; request: NotificationPublicationRequest }): Publication {
  const stored = normalizeNotificationCommand({
    requestKey: record.requestKey, requestedAt: record.requestedAt, recipients: record.recipients,
    category: record.category, content: record.content,
    ...(record.explicitExpiresAt ? { expiresAt: record.explicitExpiresAt } : {}),
  });
  if (JSON.stringify(stored) !== JSON.stringify(request.command)
    || record.actorUserId !== request.actorUserId || record.feedbackId !== request.feedbackId || record.contactId !== request.contactId) {
    throw notificationError("notification_idempotency_conflict");
  }
  return publicationResult(record);
}

function publicationResult(record: Publication): Publication {
  return {
    notificationId: record.notificationId, status: record.status, publishedAt: record.publishedAt,
    expiresAt: record.expiresAt, recipientCount: record.recipientCount,
  };
}
