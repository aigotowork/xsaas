import { type } from "@orpc/contract";
import { browserOperation } from "@xsaas/saas-server/contracts/browser-operation.ts";
import type { MyNotificationPage, NotificationReadResult } from "@xsaas/saas-server/modules/notifications/index.ts";
import { myNotificationsSchema, notificationIdSchema } from "@xsaas/saas-server/modules/communications/schemas/notification.schema.ts";

export const notificationBrowserContract = {
  getNotificationInbox: browserOperation({ operationId: "getNotificationInbox", serverAction: "notifications", auth: "session", input: myNotificationsSchema, output: type<{ page: MyNotificationPage; unreadCount: number }>() }),
  markNotificationRead: browserOperation({ operationId: "markNotificationRead", serverAction: "notifications", auth: "session", input: notificationIdSchema, output: type<NotificationReadResult>() }),
};
