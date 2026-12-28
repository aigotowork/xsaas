/** @aiPurpose Apply personal inbox validation, locale selection and pagination through injected capabilities. */
import "server-only";
import { myNotificationsSchema, notificationIdSchema } from "@xsaas/saas-server/modules/communications/schemas/notification.schema.ts";
import type { NotificationInbox, NotificationServiceDependencies } from "./contracts";
import { notificationRepoCall } from "./repository";
import { notificationError, parseNotificationInput, readNotificationCursor, writeNotificationCursor } from "./rules";

/** @aiPurpose Create personal receipt operations without acquiring session or database state. @aiUsage Access is checked for every operation; storage enforces ownership and visibility. */
export function createNotificationInbox({ repo, access, now }: NotificationServiceDependencies): NotificationInbox {
  return {
    async list(input) {
      const userId = await access.requirePersonalUser();
      const { locale, limit, cursor, unreadOnly } = parseNotificationInput({ schema: myNotificationsSchema, input });
      const filter = unreadOnly ? "unread" : "all";
      const boundary = readNotificationCursor({ cursor, owner: userId, filter });
      const records = await notificationRepoCall(() => repo.listInbox({ userId, now: now(), limit: limit + 1, boundary, unreadOnly }));
      const items = records.slice(0, limit).map((record) => {
        const variant = record.content.variants.find((entry) => entry.locale === locale)
          ?? record.content.variants.find((entry) => entry.locale === record.content.sourceLocale);
        if (!variant) {
          throw notificationError("notification_temporarily_unavailable");
        }
        return { notificationId: record.notificationId, category: record.category, title: variant.title, body: variant.body,
          target: record.content.target ?? null, publishedAt: record.publishedAt, expiresAt: record.expiresAt, readAt: record.readAt };
      });
      const last = items.at(-1);
      return { items, nextCursor: records.length > limit && last
        ? writeNotificationCursor({ owner: userId, filter, at: Date.parse(last.publishedAt), id: last.notificationId }) : null };
    },
    async countUnread() {
      const userId = await access.requirePersonalUser();
      return notificationRepoCall(() => repo.countUnread({ userId, now: now() }));
    },
    async markRead(input) {
      const userId = await access.requirePersonalUser();
      const { notificationId } = parseNotificationInput({ schema: notificationIdSchema, input });
      const result = await notificationRepoCall(() => repo.markRead({ userId, notificationId, now: now() }));
      if (!result) {
        throw notificationError("notification_not_found");
      }
      return result;
    },
  };
}
