/** @aiPurpose Verify native email injection, original command binding and guard-before-composition. */
import { call } from "@orpc/server";
import { Hono } from "hono";
import { beforeEach, expect, test, vi } from "vitest";
import { ADMIN_API_BASE_PATH } from "@xsaas/app/config/constants.ts";
import type { EmailAdministration, EmailAdmission } from "@xsaas/saas-server/modules/email/index.ts";
import type { ApiEnv } from "@xsaas/saas-server/runtime/http/types.ts";
import { ActionError } from "@xsaas/saas-server/contracts/action-error.ts";

const authorize = vi.hoisted(() => vi.fn());
vi.mock("server-only", () => ({}));
import { createOperationContext } from "@xsaas/saas-server/runtime/operation/operation.ts";
import { runWithPrincipal, type ApiPrincipal } from "@xsaas/saas-server/runtime/operation/principal.ts";
import { createAdminOperation } from "@xsaas/saas-server/runtime/http/admin/operation.ts";
import { createContractRoutes } from "@xsaas/saas-server/runtime/http/runtime/contracts/contract-routes.ts";
import { problemJsonErrorHandler } from "@xsaas/saas-server/runtime/http/middleware/problem-json.ts";
import { adminMailRouter } from "./mail";

const adminOperation = createAdminOperation({
  createIdentity: () => ({ assertPrincipal: authorize, assertAnyPrincipal: vi.fn(), isLiveAdmin: vi.fn() }),
  readCookieSession: async () => null,
  isLiveAdmin: async () => false,
  createAnalyticsAttribution: () => async () => ({ sourceSurface: "rest", contextId: null }),
});

beforeEach(() => { authorize.mockReset().mockResolvedValue({ userId: "trusted-admin" }); });

function mail() {
  return {
    sendEmail: vi.fn<EmailAdministration["sendEmail"]>(),
    replyToEmail: vi.fn<EmailAdministration["replyToEmail"]>(),
    findEmailRequest: vi.fn<EmailAdministration["findEmailRequest"]>(),
    listEmailConversations: vi.fn<EmailAdministration["listEmailConversations"]>().mockResolvedValue({ items: [], nextCursor: null }),
    getEmailConversation: vi.fn<EmailAdministration["getEmailConversation"]>(),
    getEmailMessage: vi.fn<EmailAdministration["getEmailMessage"]>(),
    openEmailContent: vi.fn<EmailAdministration["openEmailContent"]>(),
    listEmailActivity: vi.fn<EmailAdministration["listEmailActivity"]>(),
    getEmailReceipt: vi.fn<EmailAdministration["getEmailReceipt"]>(),
    getEmailAttempts: vi.fn<EmailAdministration["getEmailAttempts"]>(),
    getEmailDiagnostics: vi.fn<EmailAdministration["getEmailDiagnostics"]>(),
    retryEmailWork: vi.fn<EmailAdministration["retryEmailWork"]>(),
    deleteEmailContent: vi.fn<EmailAdministration["deleteEmailContent"]>(),
  } satisfies EmailAdministration;
}

test("native handlers retain the original key/time and bind the source to the trusted actor", async () => {
  const email = mail();
  const command = { requestKey: "original-key", requestedAt: "2026-11-02T12:00:00.000Z", recipient: { kind: "external" as const, address: "recipient@example.org" }, content: { subject: "Subject", text: "Message" } };
  const admission: EmailAdmission = { disposition: "replayed", receipt: { messageId: "message", conversationId: "conversation", acceptedAt: command.requestedAt, submission: "unknown", delivery: "unobserved", queue: "dispatched", providerMessageId: null, failureCode: "EMAIL_ATTEMPT_LOST" } };
  email.sendEmail.mockResolvedValue(admission);
  const principal: ApiPrincipal = {
    kind: "api-key", keyId: "staff-key", userId: "trusted-admin", scopes: ["admin:write"],
    user: {} as ApiPrincipal["user"], teams: [], audience: { type: "personal" },
  };
  await runWithPrincipal(principal, async () => {
    expect(await call(adminMailRouter.adminSendMail, { body: command }, { context: { mail: email, operation: operation() } })).toEqual(admission);
    expect(email.sendEmail).toHaveBeenCalledExactlyOnceWith({ ...command, source: { kind: "admin", id: "trusted-admin" } });
    email.findEmailRequest.mockResolvedValue({ state: "found", receipt: admission.receipt });
    await call(adminMailRouter.adminFindMailRequest, { query: { requestKey: command.requestKey } }, { context: { mail: email, operation: operation() } });
    expect(email.findEmailRequest).toHaveBeenCalledExactlyOnceWith({ requestKey: command.requestKey, source: { kind: "admin", id: "trusted-admin" } });
  });
});

test("HTTP requests resolve their own capability only after authorization", async () => {
  const first = mail();
  const second = mail();
  const createMail = vi.fn().mockReturnValueOnce(first).mockReturnValueOnce(second);
  const app = new Hono<ApiEnv>().basePath(ADMIN_API_BASE_PATH);
  app.onError(problemJsonErrorHandler);
  app.route("/", createContractRoutes({ router: adminMailRouter, basePath: ADMIN_API_BASE_PATH, guard: adminOperation, createContext: () => ({ mail: createMail() }) }));
  expect(createMail).not.toHaveBeenCalled();
  expect((await app.request(`${ADMIN_API_BASE_PATH}/mail?limit=2`)).status).toBe(200);
  expect((await app.request(`${ADMIN_API_BASE_PATH}/mail?limit=3`)).status).toBe(200);
  expect(first.listEmailConversations).toHaveBeenCalledWith({ cursor: null, limit: 2, attentionOnly: false });
  expect(second.listEmailConversations).toHaveBeenCalledWith({ cursor: null, limit: 3, attentionOnly: false });
  authorize.mockRejectedValueOnce(new ActionError("FORBIDDEN", "Forbidden"));
  expect((await app.request(`${ADMIN_API_BASE_PATH}/mail`, { method: "POST", body: "malformed" })).status).toBe(403);
  expect(createMail).toHaveBeenCalledTimes(2);
});

function operation() {
  return createOperationContext({
    policy: { auth: "admin", scope: "admin:read", serverAction: false }, clientIp: null,
    authorizeAdmin: async () => ({ userId: "trusted-admin" }),
  });
}
