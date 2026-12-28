import "server-only";
import { implement } from "@orpc/server";
import { notificationBrowserContract } from "@xsaas/saas-server/contracts/browser/notifications.ts";
import { operationMiddleware, type OperationContext } from "@xsaas/saas-server/runtime/operation/operation.ts";
import type { NotificationInbox } from "@xsaas/saas-server/modules/notifications/index.ts";

const implementation = implement(notificationBrowserContract).$context<NotificationInboxContext>().use(operationMiddleware);

export const notificationBrowserRouter = implementation.router({
  getNotificationInbox: implementation.getNotificationInbox.handler(async ({ input, context }) => {
    const [page, unreadCount] = await Promise.all([context.notificationInbox.list(input), context.notificationInbox.countUnread()]);
    return { page, unreadCount };
  }),
  markNotificationRead: implementation.markNotificationRead.handler(({ input, context }) => context.notificationInbox.markRead(input)),
});

interface NotificationInboxContext {
  operation: OperationContext;
  notificationInbox: NotificationInbox;
}
