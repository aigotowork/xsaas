import { call, implement } from "@orpc/server";
import { beforeEach, expect, test, vi } from "vitest";

import { publicOperation, type PublicOperationPolicy } from "@xsaas/saas-server/contracts/public-operation.ts";
import type { ApiPrincipal } from "@xsaas/saas-server/runtime/operation/principal.ts";
import type { OperationAudienceGuard, OperationCapabilityGuard, OperationContext } from "./operation";
import { assertOperationAudience } from "./audience-guards";
import { z } from "@xsaas/saas-server/contracts/validation.ts";
import type { RateLimitConfig, RateLimitSnapshot } from "@xsaas/saas-cloudflare/runtime/with-rate-limit.ts";

const { consumeRateLimit, assertCapability } = vi.hoisted(() => ({
  assertCapability: vi.fn<OperationCapabilityGuard>(),
  consumeRateLimit: vi.fn<(input: RateLimitConfig) => Promise<RateLimitSnapshot | null>>(),
}));

vi.mock("server-only", () => ({}));
vi.mock("@xsaas/saas-server/runtime/utils/http/get-IP.ts", () => ({ getIP: vi.fn() }));
vi.mock("@xsaas/saas-cloudflare/runtime/rate-limit.ts", () => ({ checkRateLimit: vi.fn(), resetRateLimit: vi.fn() }));
vi.mock("@xsaas/saas-cloudflare/runtime/with-rate-limit.ts", async (importOriginal) => ({
  ...await importOriginal<typeof import("@xsaas/saas-cloudflare/runtime/with-rate-limit.ts")>(), consumeRateLimit,
}));

const { createOperationContext, operationMiddleware } = await import("./operation");
const { ActionError } = await import("@xsaas/saas-server/contracts/action-error.ts");
const { runWithPrincipal } = await import("@xsaas/saas-server/runtime/operation/principal.ts");
const { RATE_LIMITS } = await import("@xsaas/saas-cloudflare/runtime/with-rate-limit.ts");

const POLICY: PublicOperationPolicy = { serverAction: false, auth: "none", scope: null, audience: "any", rateLimit: "RESET_PASSWORD" };
const PRINCIPAL: ApiPrincipal = {
  kind: "api-key", keyId: "key", userId: "user", teams: [], scopes: ["teams:read"], audience: { type: "personal" },
  user: {
    id: "user", email: "actor@example.test", firstName: null, lastName: null, role: "user",
    emailVerified: true, emailVerifiedAt: null, avatar: null, preferredLocale: null,
    createdAt: new Date(0), updatedAt: new Date(0), bannedAt: null,
  },
};

beforeEach(() => {
  consumeRateLimit.mockReset().mockResolvedValue(null);
  assertCapability.mockReset();
});

test("admission and concurrent native calls share one pending preflight and its quota", async () => {
  const quota = { limit: 7, remaining: 6, resetSeconds: 10, windowInSeconds: 60 };
  let release: (value: RateLimitSnapshot) => void = () => {};
  const pending = new Promise<RateLimitSnapshot>((resolve) => {
    release = resolve;
  });
  consumeRateLimit.mockReturnValue(pending);
  const operation = createOperationContext({ policy: POLICY, clientIp: "192.0.2.1" });
  const handler = vi.fn(() => ({ ok: true }));
  const procedure = nativeProcedure(handler);
  const first = operation.authorize();
  const second = operation.authorize();
  const calls = Promise.all([call(procedure, {}, { context: { operation } }), call(procedure, {}, { context: { operation } })]);

  expect(second).toBe(first);
  expect(handler).not.toHaveBeenCalled();
  release(quota);

  await expect(first).resolves.toBe(quota);
  await expect(calls).resolves.toEqual([{ ok: true }, { ok: true }]);
  expect(operation.authorize()).toBe(first);
  expect(consumeRateLimit).toHaveBeenCalledExactlyOnceWith({ ...RATE_LIMITS.RESET_PASSWORD, clientIp: "192.0.2.1" });
  expect(handler).toHaveBeenCalledTimes(2);
});

test("a rejected admission stays cached through native middleware and preserves the original failure", async () => {
  const failure = new ActionError("SERVICE_UNAVAILABLE", "Admission unavailable.");
  consumeRateLimit.mockRejectedValue(failure);
  const operation = createOperationContext({ policy: POLICY, clientIp: null });
  const handler = vi.fn(() => ({ ok: true }));
  const procedure = nativeProcedure(handler);
  const authorization = operation.authorize();

  await expect(authorization).rejects.toBe(failure);
  expect(operation.authorize()).toBe(authorization);
  await expect(call(procedure, {}, { context: { operation } })).rejects.toBe(failure);
  await expect(call(procedure, {}, { context: { operation } })).rejects.toBe(failure);
  expect(consumeRateLimit).toHaveBeenCalledOnce();
  expect(handler).not.toHaveBeenCalled();
});

test("failed and successful invocations retain independent authorization state", async () => {
  const failure = new ActionError("SERVICE_UNAVAILABLE", "First invocation unavailable.");
  const quota = { limit: 7, remaining: 5, resetSeconds: 20, windowInSeconds: 60 };
  consumeRateLimit.mockImplementation(async ({ clientIp }) => {
    if (clientIp === "192.0.2.1") {
      throw failure;
    }
    return quota;
  });
  const first = createOperationContext({ policy: POLICY, clientIp: "192.0.2.1" });
  const second = createOperationContext({ policy: POLICY, clientIp: "192.0.2.2" });
  const firstAuthorization = first.authorize();
  const secondAuthorization = second.authorize();

  expect(firstAuthorization).not.toBe(secondAuthorization);
  await expect(Promise.allSettled([firstAuthorization, secondAuthorization])).resolves.toEqual([
    { status: "rejected", reason: failure }, { status: "fulfilled", value: quota },
  ]);
  expect(first.authorize()).toBe(firstAuthorization);
  expect(second.authorize()).toBe(secondAuthorization);
  expect(consumeRateLimit).toHaveBeenCalledTimes(2);
});

test("rich invocation facts retain locale memoization and native header ports", async () => {
  const getLocale = vi.fn(async () => "en" as const);
  const getAnalyticsAttribution = vi.fn(async () => ({ sourceSurface: "web" as const, contextId: "context-one" }));
  const headers = new Headers({ cookie: "native=session" });
  const getRequestHeaders = vi.fn(async () => headers);
  const applyResponseHeaders = vi.fn(async (__headers: Headers) => {});
  const operation = createOperationContext({ policy: POLICY, clientIp: null, getLocale, getAnalyticsAttribution, getRequestHeaders, applyResponseHeaders });
  const locale = operation.getLocale();
  expect(operation.getLocale()).toBe(locale);
  expect(await locale).toBe("en");
  expect(getLocale).toHaveBeenCalledOnce();
  expect(await operation.getAnalyticsAttribution({ userId: "actor-one" })).toEqual({ sourceSurface: "web", contextId: "context-one" });
  expect(getAnalyticsAttribution).toHaveBeenCalledExactlyOnceWith({ userId: "actor-one" });
  expect(await operation.getRequestHeaders?.()).toBe(headers);
  const responseHeaders = new Headers({ "cache-control": "no-store" });
  await operation.applyResponseHeaders?.(responseHeaders);
  expect(applyResponseHeaders).toHaveBeenCalledExactlyOnceWith(responseHeaders);
});

test("browser session admission and a custom user-or-ip rule share the same preflight", async () => {
  const authorizeSession = vi.fn(async () => ({ userId: "browser-user" }));
  const rule = { identifier: "fixture-rate", limit: 3, windowInSeconds: 60 };
  const operation = createOperationContext({
    policy: { auth: "verified", serverAction: "fixture", rateLimit: rule, rateLimitKey: "user-or-ip" },
    clientIp: "192.0.2.8", authorizeSession,
  });
  const admission = operation.authorize();
  expect(operation.authorize()).toBe(admission);
  await admission;
  expect(authorizeSession).toHaveBeenCalledExactlyOnceWith("verified");
  expect(consumeRateLimit).toHaveBeenCalledExactlyOnceWith({ ...rule, clientIp: "192.0.2.8", userIdentifier: "browser-user" });
});

test("missing-principal rejection is cached and another bearer invocation authorizes independently", async () => {
  const policy: PublicOperationPolicy = { ...POLICY, auth: "bearer", scope: "teams:read", audience: "any" };
  const refused = createOperationContext({ policy, clientIp: null });
  const authorization = refused.authorize();
  await expect(authorization).rejects.toMatchObject({ code: "NOT_AUTHORIZED" });
  expect(consumeRateLimit).not.toHaveBeenCalled();
  await runWithPrincipal(PRINCIPAL, async () => {
    expect(refused.authorize()).toBe(authorization);
    await expect(refused.authorize()).rejects.toMatchObject({ code: "NOT_AUTHORIZED" });
    const admitted = createOperationContext({ policy, clientIp: null });
    await expect(admitted.authorize()).resolves.toBeNull();
  });

  expect(consumeRateLimit).toHaveBeenCalledOnce();
});

function nativeProcedure(handler: () => { ok: boolean }) {
  const contract = publicOperation({
    serverAction: false, operationId: "nativePreflight", method: "POST", path: "/native-preflight", auth: "none",
    rateLimit: "RESET_PASSWORD", input: z.object({}), output: z.object({ ok: z.boolean() }),
  });
  return implement(contract).$context<{ operation: OperationContext }>().use(operationMiddleware).handler(handler);
}

test("a disabled CMS capability refuses before admin authorization or quota and caches that failure", async () => {
  const failure = new ActionError("PRECONDITION_FAILED", "CMS is disabled.");
  assertCapability.mockImplementation(() => { throw failure; });
  const authorizeAdmin = vi.fn(async () => ({ userId: "admin" }));
  const operation = createOperationContext({
    policy: { auth: "admin", capability: "cms", serverAction: "cms", rateLimit: "UPLOAD" },
    clientIp: null, authorizeAdmin, assertCapability,
  });
  const admission = operation.authorize();
  await expect(admission).rejects.toBe(failure);
  expect(operation.authorize()).toBe(admission);
  expect(assertCapability).toHaveBeenCalledExactlyOnceWith("cms");
  expect(authorizeAdmin).not.toHaveBeenCalled();
  expect(consumeRateLimit).not.toHaveBeenCalled();
});

test("successful CMS admission performs one capability and live-admin check per invocation", async () => {
  const authorizeAdmin = vi.fn(async () => ({ userId: "admin" }));
  const operation = createOperationContext({
    policy: { auth: "admin", capability: "cms", serverAction: "cms" }, clientIp: null, authorizeAdmin, assertCapability,
  });
  await Promise.all([operation.authorize(), operation.authorize()]);
  await operation.authorize();
  expect(assertCapability).toHaveBeenCalledExactlyOnceWith("cms");
  expect(authorizeAdmin).toHaveBeenCalledOnce();
  expect(consumeRateLimit).not.toHaveBeenCalled();
});

test("a required capability without its injected guard fails closed before identity or quota", async () => {
  const authorizeAdmin = vi.fn(async () => ({ userId: "admin" }));
  const operation = createOperationContext({
    policy: { auth: "admin", capability: "cms", serverAction: "cms", rateLimit: "UPLOAD" },
    clientIp: null, authorizeAdmin,
  });
  const admission = operation.authorize();
  await expect(admission).rejects.toThrow("Operation capability admission is not configured.");
  expect(operation.authorize()).toBe(admission);
  expect(authorizeAdmin).not.toHaveBeenCalled();
  expect(consumeRateLimit).not.toHaveBeenCalled();
});

test("asynchronous capability admission completes before live identity and quota", async () => {
  let release: () => void = () => {};
  const pending = new Promise<void>((resolve) => {
    release = resolve;
  });
  assertCapability.mockReturnValue(pending);
  const authorizeAdmin = vi.fn(async () => ({ userId: "admin" }));
  const operation = createOperationContext({
    policy: { auth: "admin", capability: "cms", serverAction: "cms", rateLimit: "UPLOAD", rateLimitKey: "user" },
    clientIp: null, authorizeAdmin, assertCapability,
  });
  const admission = operation.authorize();
  expect(operation.authorize()).toBe(admission);
  expect(authorizeAdmin).not.toHaveBeenCalled();
  expect(consumeRateLimit).not.toHaveBeenCalled();
  release();
  await admission;
  expect(assertCapability).toHaveBeenCalledExactlyOnceWith("cms");
  expect(authorizeAdmin).toHaveBeenCalledOnce();
  expect(consumeRateLimit).toHaveBeenCalledExactlyOnceWith({ ...RATE_LIMITS.UPLOAD, clientIp: null, userIdentifier: "admin" });
});

test("a narrower bearer audience without its injected guard fails closed", async () => {
  await runWithPrincipal(PRINCIPAL, async () => {
    const operation = createOperationContext({
      policy: { ...POLICY, auth: "bearer", audience: "account", scope: "teams:read" }, clientIp: null,
    });
    const admission = operation.authorize();
    await expect(admission).rejects.toThrow("Operation audience admission is not configured.");
    expect(operation.authorize()).toBe(admission);
    expect(consumeRateLimit).not.toHaveBeenCalled();
  });
});

test("injected native audience refusal retains its reason before scope or quota", async () => {
  const assertAudience = vi.fn<OperationAudienceGuard>(assertOperationAudience);
  await runWithPrincipal({ ...PRINCIPAL, scopes: [], audience: { type: "team", teamId: "owned-team" } }, async () => {
    const operation = createOperationContext({
      policy: { ...POLICY, auth: "bearer", audience: "team", scope: "teams:read" },
      teamId: "other-team", clientIp: null, assertAudience,
    });
    const admission = operation.authorize();
    await expect(admission).rejects.toMatchObject({
      code: "FORBIDDEN", messageKey: "Client.Settings.ApiKeys.errorTeamKeyOtherTeam", messageParams: { teamId: "owned-team" },
    });
    expect(operation.authorize()).toBe(admission);
    expect(assertAudience).toHaveBeenCalledExactlyOnceWith({ audience: "team", teamId: "other-team" });
    expect(consumeRateLimit).not.toHaveBeenCalled();
  });
});

test("successful injected bearer audience admission runs once with the invocation", async () => {
  const assertAudience = vi.fn<OperationAudienceGuard>(assertOperationAudience);
  await runWithPrincipal(PRINCIPAL, async () => {
    const operation = createOperationContext({
      policy: { ...POLICY, auth: "bearer", audience: "account", scope: "teams:read" }, clientIp: null, assertAudience,
    });
    await Promise.all([operation.authorize(), operation.authorize()]);
    expect(assertAudience).toHaveBeenCalledExactlyOnceWith({ audience: "account", teamId: undefined });
    expect(consumeRateLimit).toHaveBeenCalledOnce();
  });
});

test("a bearer Action requires explicit session authorization before invoking its reader", async () => {
  const authorizeSession = vi.fn(async () => ({ userId: "browser-user" }));
  const policy: PublicOperationPolicy = { ...POLICY, auth: "bearer" };
  const refused = createOperationContext({ policy, clientIp: null, authorizeSession });
  await expect(refused.authorize()).rejects.toMatchObject({ code: "FORBIDDEN", messageKey: "Client.Errors.notAuthorized" });
  expect(authorizeSession).not.toHaveBeenCalled();
  expect(consumeRateLimit).not.toHaveBeenCalled();

  const admitted = createOperationContext({ policy: { ...policy, sessionAuth: "verified", rateLimitKey: "user" }, clientIp: null, authorizeSession });
  await admitted.authorize();
  expect(authorizeSession).toHaveBeenCalledExactlyOnceWith("verified");
  expect(consumeRateLimit).toHaveBeenCalledExactlyOnceWith({ ...RATE_LIMITS.RESET_PASSWORD, clientIp: null, userIdentifier: "browser-user" });
});

test.each([
  ["admin", "FORBIDDEN", "Client.Errors.notAuthorized"],
  ["session", "NOT_AUTHORIZED", "Client.Errors.notAuthenticated"],
  ["verified", "NOT_AUTHORIZED", "Client.Errors.notAuthenticated"],
] as const)("missing %s authorization preserves its refusal and never charges quota", async (auth, code, messageKey) => {
  const operation = createOperationContext({ policy: { auth, serverAction: "fixture", rateLimit: "RESET_PASSWORD" }, clientIp: null });
  await expect(operation.authorize()).rejects.toMatchObject({ code, messageKey });
  expect(consumeRateLimit).not.toHaveBeenCalled();
});

test("optional identity is read only for a user-or-ip rule", async () => {
  const getOptionalUserId = vi.fn(async () => "optional-user");
  const userOnly = createOperationContext({ policy: { ...POLICY, rateLimitKey: "user" }, clientIp: null, getOptionalUserId });
  await expect(userOnly.authorize()).rejects.toMatchObject({ code: "NOT_AUTHORIZED" });
  expect(getOptionalUserId).not.toHaveBeenCalled();

  const userOrIp = createOperationContext({ policy: { ...POLICY, rateLimitKey: "user-or-ip" }, clientIp: null, getOptionalUserId });
  await Promise.all([userOrIp.authorize(), userOrIp.authorize()]);
  expect(getOptionalUserId).toHaveBeenCalledOnce();
  expect(consumeRateLimit).toHaveBeenCalledExactlyOnceWith({ ...RATE_LIMITS.RESET_PASSWORD, clientIp: null, userIdentifier: "optional-user" });
});
