/** @aiPurpose Verify injected feedback capabilities, native date projection and guard-before-provider ordering. */
import { call } from "@orpc/server";
import { Hono, type MiddlewareHandler } from "hono";
import { expect, test, vi } from "vitest";
import { ADMIN_API_BASE_PATH } from "@xsaas/app/config/constants.ts";
import { DEFAULT_LOCALE } from "@xsaas/app/config/i18n/config.ts";
import { ActionError } from "@xsaas/saas-server/contracts/action-error.ts";
import type { FeedbackAdministration, FeedbackContactAttempt, FeedbackDetail, FeedbackSummary } from "@xsaas/saas-server/modules/feedback/index.ts";
import type { ApiEnv } from "@xsaas/saas-server/runtime/http/types.ts";

const authorize = vi.fn();
vi.mock("server-only", () => ({}));
import { createOperationContext } from "@xsaas/saas-server/runtime/operation/operation.ts";
import { problemJsonErrorHandler } from "@xsaas/saas-server/runtime/http/middleware/problem-json.ts";
import { createContractRoutes } from "@xsaas/saas-server/runtime/http/runtime/contracts/contract-routes.ts";
import { adminFeedbackRouter } from "./feedback";

test("all native handlers use the supplied feedback capability and map Date values to ISO", async () => {
  const { feedback, detail, contact } = fixture();
  const options = { context: { feedback, operation: operation() } };
  const params = { feedbackId: detail.id };
  const query = { page: "1", pageSize: "10" };
  const wireDetail = { ...detail, createdAt: detail.createdAt.toISOString(), handledAt: null };
  const { replayed, ...receipt } = contact;
  const wireContact = { ...receipt, createdAt: contact.createdAt.toISOString() };
  const summary: FeedbackSummary = { id: detail.id, source: detail.source, state: detail.state, userId: detail.userId,
    hasContactEmail: detail.hasContactEmail, excerpt: detail.excerpt, createdAt: detail.createdAt };
  const wireSummary = { ...summary, createdAt: detail.createdAt.toISOString() };
  feedback.listFeedback.mockResolvedValue({ entries: [summary], totalCount: 1, page: 1, pageSize: 10 });
  expect(await call(adminFeedbackRouter.adminListFeedback, { query }, options)).toEqual({ entries: [wireSummary], totalCount: 1, page: 1, pageSize: 10 });
  expect(await call(adminFeedbackRouter.adminGetFeedback, { params }, options)).toEqual(wireDetail);
  expect(await call(adminFeedbackRouter.adminSetFeedbackHandling, { params, body: { state: "handled", expectedRevision: 0 } }, options)).toEqual(wireDetail);
  const body = { requestKey: contact.requestKey, command: { channel: "email" as const, content: { subject: "Explicit contact", text: "Original submitter" } } };
  expect(await call(adminFeedbackRouter.adminContactFeedbackSubmitter, { params, body }, options)).toEqual({ ...wireContact, replayed });
  const lookup = { ...params, requestKey: contact.requestKey };
  expect(await call(adminFeedbackRouter.adminGetFeedbackContact, { params: lookup }, options)).toEqual(wireContact);
  expect(await call(adminFeedbackRouter.adminListFeedbackContacts, { params, query }, options)).toEqual({ entries: [wireContact], totalCount: 1, page: 1, pageSize: 10 });
  expect(feedback.listFeedback).toHaveBeenCalledWith({ page: 1, pageSize: 10 });
  expect(feedback.getFeedback).toHaveBeenCalledWith(params);
  expect(feedback.setFeedbackHandling).toHaveBeenCalledWith({ ...params, state: "handled", expectedRevision: 0 });
  expect(feedback.contactFeedbackSubmitter).toHaveBeenCalledWith({ ...params, ...body });
  expect(feedback.getFeedbackContact).toHaveBeenCalledWith(lookup);
  expect(feedback.listFeedbackContacts).toHaveBeenCalledWith({ ...params, page: 1, pageSize: 10 });
});

test("HTTP acquires separate request capabilities after the admin guard", async () => {
  authorize.mockReset();
  const first = fixture();
  const second = fixture();
  second.feedback.getFeedback.mockResolvedValue({ ...second.detail, message: "Second application" });
  const createFeedback = vi.fn().mockReturnValueOnce(first.feedback).mockReturnValueOnce(second.feedback);
  const app = new Hono<ApiEnv>().basePath(ADMIN_API_BASE_PATH);
  app.onError(problemJsonErrorHandler);
  app.route("/", createContractRoutes({ router: adminFeedbackRouter, basePath: ADMIN_API_BASE_PATH, guard, createContext: () => ({ feedback: createFeedback() }) }));
  expect(createFeedback).not.toHaveBeenCalled();
  const firstResponse = await app.request(`${ADMIN_API_BASE_PATH}/feedback/${first.detail.id}`);
  expect(firstResponse.status).toBe(200);
  expect(await firstResponse.json()).toMatchObject({ message: first.detail.message, createdAt: first.detail.createdAt.toISOString() });
  const secondResponse = await app.request(`${ADMIN_API_BASE_PATH}/feedback/${second.detail.id}`);
  expect(secondResponse.status).toBe(200);
  expect(await secondResponse.json()).toMatchObject({ message: "Second application" });
  expect(createFeedback).toHaveBeenCalledTimes(2);
  authorize.mockRejectedValueOnce(new ActionError("FORBIDDEN", "Refused"));
  const refused = await app.request(`${ADMIN_API_BASE_PATH}/feedback/${first.detail.id}/handling`, { method: "PATCH", body: "malformed" });
  expect(refused.status).toBe(403);
  expect(createFeedback).toHaveBeenCalledTimes(2);
});

function fixture() {
  const detail: FeedbackDetail = {
    id: "fb_original", source: "public_api", state: "new", userId: "submitter", hasContactEmail: true, excerpt: "Original",
    createdAt: new Date("2026-11-02T12:00:00.000Z"), message: "Original", contactEmail: "original@example.com", sourcePath: null,
    locale: DEFAULT_LOCALE, revision: 0, handledAt: null, handledByUserId: null,
    contactOptions: { email: { available: true, reason: null }, notification: { available: true, reason: null } },
  };
  const contact: FeedbackContactAttempt = {
    contactId: "fbc_original", requestKey: "2d6164bb-f49a-4f22-b791-58841036f936", actorUserId: "admin", createdAt: detail.createdAt,
    channel: "email", acceptance: { state: "accepted", targetId: "email_original" }, target: { state: "unavailable" }, replayed: false,
  };
  const { replayed: __replayed, ...receipt } = contact;
  const feedback = {
    listFeedback: vi.fn<FeedbackAdministration["listFeedback"]>(),
    getFeedback: vi.fn<FeedbackAdministration["getFeedback"]>().mockResolvedValue(detail),
    setFeedbackHandling: vi.fn<FeedbackAdministration["setFeedbackHandling"]>().mockResolvedValue(detail),
    contactFeedbackSubmitter: vi.fn<FeedbackAdministration["contactFeedbackSubmitter"]>().mockResolvedValue(contact),
    getFeedbackContact: vi.fn<FeedbackAdministration["getFeedbackContact"]>().mockResolvedValue(receipt),
    listFeedbackContacts: vi.fn<FeedbackAdministration["listFeedbackContacts"]>().mockResolvedValue({ entries: [receipt], totalCount: 1, page: 1, pageSize: 10 }),
  } satisfies FeedbackAdministration;
  return { feedback, detail, contact };
}

function guard(): [MiddlewareHandler<ApiEnv>] {
  return [async (context, next) => {
    const invocation = createOperationContext({
      policy: { auth: "admin", scope: "admin:read", serverAction: false }, clientIp: null,
      authorizeAdmin: async () => { await authorize(); return { userId: "trusted-admin" }; },
      getCookieSession: async () => null,
      getRequestHeaders: async () => new Headers(context.req.raw.headers),
      applyResponseHeaders: async (headers) => { headers.forEach((value, name) => context.header(name, value)); },
    });
    context.set("operationContext", invocation);
    await invocation.authorize();
    await next();
  }];
}

function operation() {
  return createOperationContext({
    policy: { auth: "admin", scope: "admin:read", serverAction: false }, clientIp: null,
    authorizeAdmin: async () => ({ userId: "trusted-admin" }),
  });
}
