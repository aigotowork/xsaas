/** @aiPurpose Verify notification policy declarations and native oRPC bindings with injected services. */
import { call } from "@orpc/server";
import { Hono } from "hono";
import { beforeEach, describe, expect, test, vi } from "vitest";
import { ADMIN_API_BASE_PATH } from "@xsaas/app/config/constants.ts";
import { DEFAULT_LOCALE } from "@xsaas/app/config/i18n/config.ts";
import { ActionError } from "@xsaas/saas-server/contracts/action-error.ts";
import type { NotificationAdministration, NotificationCommand, AdminNotification, Publication } from "@xsaas/saas-server/modules/notifications/index.ts";
import type { ApiEnv } from "@xsaas/saas-server/runtime/http/types.ts";

const { authorize } = vi.hoisted(() => ({ authorize: vi.fn() }));
vi.mock("server-only", () => ({}));
import { createAdminOperation, readAdminOperationPolicy } from "@xsaas/saas-server/runtime/http/admin/operation.ts";
import { createOperationContext } from "@xsaas/saas-server/runtime/operation/operation.ts";
import { problemJsonErrorHandler } from "@xsaas/saas-server/runtime/http/middleware/problem-json.ts";
import { adminNotificationRouter } from "./notifications";
import { createContractRoutes } from "@xsaas/saas-server/runtime/http/runtime/contracts/contract-routes.ts";

const adminOperation = createAdminOperation({
  createIdentity: () => ({ assertPrincipal: authorize, assertAnyPrincipal: vi.fn(), isLiveAdmin: vi.fn() }),
  readCookieSession: async () => null,
  isLiveAdmin: async () => false,
  createAnalyticsAttribution: () => async () => ({ sourceSurface: "rest", contextId: null }),
});

beforeEach(() => { authorize.mockReset().mockResolvedValue({ userId: "admin-fixture" }); });

function fixture() {
  const publication: Publication = {
    notificationId: "notification-fixture", status: "completed", recipientCount: 1,
    publishedAt: "2026-11-02T00:00:00.000Z", expiresAt: "2026-11-03T00:00:00.000Z",
  };
  const command: NotificationCommand = {
    requestKey: crypto.randomUUID(), requestedAt: publication.publishedAt,
    recipients: { type: "all-users" }, category: "system",
    content: { sourceLocale: DEFAULT_LOCALE, variants: [{ locale: DEFAULT_LOCALE, title: "A notification", body: "Notification content" }] },
  };
  const record: AdminNotification = {
    ...publication, ...command, sourceNamespace: "admin", explicitExpiresAt: null,
    actorUserId: "admin-fixture", feedbackId: null, contactId: null,
  };
  const preview = { observedAt: publication.publishedAt, eligibleCount: 1, countIsLowerBound: false, capacityExceeded: false };
  const page = { items: [record], nextCursor: null };
  const notifications = {
    send: vi.fn<NotificationAdministration["send"]>().mockResolvedValue(publication),
    previewRecipients: vi.fn<NotificationAdministration["previewRecipients"]>().mockResolvedValue(preview),
    findByRequest: vi.fn<NotificationAdministration["findByRequest"]>().mockResolvedValue(publication),
    list: vi.fn<NotificationAdministration["list"]>().mockResolvedValue(page),
    inspect: vi.fn<NotificationAdministration["inspect"]>().mockResolvedValue(record),
  } satisfies NotificationAdministration;
  return { notifications, command, publication, record, preview, page };
}

describe("notification adapter authorization declarations", () => {
  test.each([
    { method: "GET", path: "/notifications", operationId: "adminListNotifications", scope: "admin:read" },
    { method: "POST", path: "/notifications/preview", operationId: "adminPreviewNotificationRecipients", scope: "admin:read" },
    { method: "GET", path: "/notifications/by-request", operationId: "adminFindNotificationByRequest", scope: "admin:read" },
    { method: "POST", path: "/notifications", operationId: "adminSendNotification", scope: "admin:write" },
    { method: "GET", path: "/notifications/:notificationId", operationId: "adminInspectNotification", scope: "admin:read" },
  ])("$operationId declares $scope", ({ method, path, operationId, scope }) => {
    const { notifications } = fixture();
    const routes = createContractRoutes({ router: adminNotificationRouter, basePath: ADMIN_API_BASE_PATH, guard: adminOperation, createContext: () => ({ notifications }) });
    const policies = routes.routes
      .filter((route) => route.method === method && route.path === path)
      .map((route) => readAdminOperationPolicy(route.handler))
      .filter(Boolean);
    expect(policies).toMatchObject([{ operationId, scope, auth: "admin" }]);
  });
});

test("native oRPC handlers consume only the supplied administration capability", async () => {
  const { notifications, command, publication, record, preview, page } = fixture();
  const options = { context: { notifications, operation: operation() } };
  expect(await call(adminNotificationRouter.adminSendNotification, { body: command }, options)).toEqual(publication);
  expect(await call(adminNotificationRouter.adminPreviewNotificationRecipients, { body: { recipients: command.recipients } }, options)).toEqual(preview);
  expect(await call(adminNotificationRouter.adminListNotifications, { query: { limit: "2" } }, options)).toEqual(page);
  expect(await call(adminNotificationRouter.adminFindNotificationByRequest, { query: { requestKey: command.requestKey } }, options)).toEqual(publication);
  expect(await call(adminNotificationRouter.adminInspectNotification, { params: { notificationId: record.notificationId } }, options)).toEqual(record);
  expect(notifications.send).toHaveBeenCalledWith(command);
  expect(notifications.previewRecipients).toHaveBeenCalledWith({ recipients: command.recipients });
  expect(notifications.list).toHaveBeenCalledWith({ limit: 2 });
  expect(notifications.findByRequest).toHaveBeenCalledWith({ requestKey: command.requestKey });
  expect(notifications.inspect).toHaveBeenCalledWith({ notificationId: record.notificationId });
  notifications.findByRequest.mockResolvedValueOnce(null);
  expect(await call(adminNotificationRouter.adminFindNotificationByRequest, { query: { requestKey: command.requestKey } }, options)).toBeNull();
});

test("HTTP requests acquire separate services after the policy guard", async () => {
  const first = fixture();
  const second = fixture();
  second.notifications.list.mockResolvedValue({ items: [], nextCursor: null });
  const createNotifications = vi.fn().mockReturnValueOnce(first.notifications).mockReturnValueOnce(second.notifications);
  const app = new Hono<ApiEnv>().basePath(ADMIN_API_BASE_PATH);
  app.onError(problemJsonErrorHandler);
  app.route("/", createContractRoutes({ router: adminNotificationRouter, basePath: ADMIN_API_BASE_PATH, guard: adminOperation, createContext: () => ({ notifications: createNotifications() }) }));
  expect(createNotifications).not.toHaveBeenCalled();
  const firstResponse = await app.request(`${ADMIN_API_BASE_PATH}/notifications?limit=2`);
  expect(firstResponse.status).toBe(200);
  expect(await firstResponse.json()).toEqual(first.page);
  const secondResponse = await app.request(`${ADMIN_API_BASE_PATH}/notifications?limit=3`);
  expect(await secondResponse.json()).toEqual({ items: [], nextCursor: null });
  expect(createNotifications).toHaveBeenCalledTimes(2);
  expect(first.notifications.list).toHaveBeenCalledWith({ limit: 2 });
  expect(second.notifications.list).toHaveBeenCalledWith({ limit: 3 });

  authorize.mockRejectedValueOnce(new ActionError("FORBIDDEN", "Forbidden"));
  const refused = await app.request(`${ADMIN_API_BASE_PATH}/notifications`, { method: "POST", body: "malformed" });
  expect(refused.status).toBe(403);
  expect(createNotifications).toHaveBeenCalledTimes(2);
});

function operation() {
  return createOperationContext({
    policy: { auth: "admin", scope: "admin:read", serverAction: false }, clientIp: null,
    authorizeAdmin: async () => ({ userId: "admin-fixture" }),
  });
}
