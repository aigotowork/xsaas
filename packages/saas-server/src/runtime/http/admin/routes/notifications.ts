/** @aiPurpose Bind notification administration to its oRPC contract using injected capabilities. */
import "server-only";
import { implement } from "@orpc/server";
import { operationMiddleware, type OperationContext } from "@xsaas/saas-server/runtime/operation/operation.ts";
import { adminNotificationContract } from "@xsaas/saas-server/contracts/admin/notifications.ts";
import type { NotificationAdministration } from "@xsaas/saas-server/modules/notifications/index.ts";

const implementation = implement(adminNotificationContract).$context<AdminNotificationContext>().use(operationMiddleware);

/** @aiPurpose Implement notification operations against the domain capability. @aiUsage Supply notifications through oRPC context; no concrete service is captured by this reusable router. */
export const adminNotificationRouter = implementation.router({
  adminListNotifications: implementation.adminListNotifications.handler(({ input, context }) => context.notifications.list(input.query)),
  adminPreviewNotificationRecipients: implementation.adminPreviewNotificationRecipients.handler(({ input, context }) => context.notifications.previewRecipients(input.body)),
  adminFindNotificationByRequest: implementation.adminFindNotificationByRequest.handler(({ input, context }) => context.notifications.findByRequest(input.query)),
  adminSendNotification: implementation.adminSendNotification.handler(({ input, context }) => context.notifications.send(input.body)),
  adminInspectNotification: implementation.adminInspectNotification.handler(({ input, context }) => context.notifications.inspect(input.params)),
});

interface AdminNotificationContext {
  operation: OperationContext;
  notifications: NotificationAdministration;
}
