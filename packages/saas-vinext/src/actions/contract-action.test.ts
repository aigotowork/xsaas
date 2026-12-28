import { implement } from "@orpc/server";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

import { publicOperation } from "@xsaas/saas-server/contracts/public-operation.ts";
import { browserOperation } from "@xsaas/saas-server/contracts/browser-operation.ts";
import { ActionError } from "@xsaas/saas-server/contracts/action-error.ts";
import { createOperationContext, operationMiddleware, type OperationContext, type OperationPolicy } from "@xsaas/saas-server/runtime/operation/operation.ts";
import { z } from "@xsaas/saas-server/contracts/validation.ts";
import { requireCookieSession } from "@xsaas/saas-server/composition/identity/current-session.ts";
import { hasRequestTransport } from "@xsaas/saas-server/runtime/utils/http/request-transport.ts";
import { hasRequestReadScope, runWithRequestReadScope } from "@xsaas/saas-cloudflare/runtime/request-read-scope.ts";

const { fakeSpan, attributes, spanNames } = vi.hoisted(() => {
  const attributes = new Map<string, unknown>();
  return {
    attributes,
    spanNames: [] as string[],
    fakeSpan: {
      isTraced: true,
      recordException: vi.fn(),
      setAttribute: vi.fn((key: string, value: unknown) => attributes.set(key, value)),
      setAttributes: vi.fn((values: Record<string, unknown>) => {
        for (const [key, value] of Object.entries(values)) {
          attributes.set(key, value);
        }
      }),
    },
  };
});

const { createAnalytics, getCurrentSession, getAuthRequestHeaders } = vi.hoisted(() => ({
  createAnalytics: vi.fn(),
  getCurrentSession: vi.fn(),
  getAuthRequestHeaders: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("cloudflare:workers", async (importOriginal) => ({
  ...await importOriginal<object>(),
  tracing: { enterSpan: (name: string, run: (span: typeof fakeSpan) => unknown) => {
    spanNames.push(name);
    return run(fakeSpan);
  } },
}));
vi.mock("@xsaas/saas-server/runtime/utils/http/get-IP.ts", () => ({ getIP: async () => null }));
vi.mock("@xsaas/saas-vinext/i18n/server.ts", () => ({
  getLocale: async () => "en",
  translateMessage: async ({ key }: { key: string }) => key,
  getMessages: async () => ({ unexpected: () => "unexpected", invalidInput: () => "invalidInput", format: (key: string) => key }),
}));
vi.mock("@xsaas/saas-server/composition/identity/current-session.ts", () => ({ getCurrentSession, requireCookieSession: vi.fn(), requireVerifiedEmail: vi.fn() }));
vi.mock("@xsaas/saas-server/composition/analytics/index.ts", () => ({ createApplicationAnalytics: createAnalytics }));
vi.mock("@xsaas/saas-server/composition/identity/index.ts", () => ({ requireApplicationLiveBrowserAdmin: vi.fn() }));
vi.mock("@xsaas/saas-server/composition/identity/auth-actions.ts", () => ({ getAuthRequestHeaders, applyAuthResponseCookies: vi.fn() }));

const { createContractAction } = await import("./contract-action");
const { createBrowserOperationContext } = await import("./application-operation-context");

beforeEach(() => {
  attributes.clear();
  spanNames.length = 0;
  fakeSpan.recordException.mockClear();
  createAnalytics.mockReset();
  getCurrentSession.mockReset();
  getAuthRequestHeaders.mockReset();
  vi.mocked(requireCookieSession).mockReset();
});

afterEach(() => vi.restoreAllMocks());

function fixture({ onSuccess, browserAction, createOperation = createBrowserOperationContext }: {
  browserAction?: false;
  onSuccess?: (result: { input: { name: string }; data: { saved: number }; operationId: string }) => void | Promise<void>;
  createOperation?: (policy: OperationPolicy) => Promise<OperationContext>;
} = {}) {
  const contract = publicOperation({
    serverAction: "fixture",
    browserAction,
    auth: "none", operationId: "saveContractThing", method: "POST", path: "/contract-thing",
    input: z.object({ name: z.string().min(1).max(20) }),
    output: z.object({ saved: z.number().int() }),
  });
  const handler = vi.fn(() => ({ saved: 1, privateValue: "private-output" }));
  const procedure = implement(contract).$context<{ operation: OperationContext }>().use(operationMiddleware)
    .handler(handler);
  const createContext = vi.fn(({ operation }: { operation: OperationContext }) => ({ operation }));
  return { action: createContractAction({ procedure, createOperation, createContext, onSuccess }), handler, createContext, policy: contract["~orpc"].meta };
}

describe("contract Action tracing", () => {
  test.each([undefined, false] as const)("the outer Action retains provider and completion with browserAction=%s and masks a render's readonly cache", async (browserAction) => {
    const onSuccess = vi.fn(() => {
      expect(hasRequestTransport()).toBe(true);
      expect(hasRequestReadScope()).toBe(false);
    });
    const { action, createContext } = fixture({ onSuccess, browserAction, createOperation: async (policy) => {
      expect(hasRequestTransport()).toBe(true);
      expect(hasRequestReadScope()).toBe(false);
      return createOperationContext({ policy, clientIp: null });
    } });
    await runWithRequestReadScope({ method: "GET", run: async () => {
      expect(await action({ name: "committed" })).toEqual({ data: { saved: 1 } });
      expect(hasRequestReadScope()).toBe(true);
    } });
    expect(createContext).toHaveBeenCalledTimes(1);
    expect(onSuccess).toHaveBeenCalledTimes(1);
    expect(hasRequestTransport()).toBe(false);
  });
  test("acquires invocation capabilities only when an Action is called", async () => {
    const { action, createContext } = fixture();
    expect(createContext).not.toHaveBeenCalled();
    await action({ name: "first" });
    await action({ name: "second" });
    expect(createContext).toHaveBeenCalledTimes(2);
    expect(createContext.mock.calls[0][0].operation).not.toBe(createContext.mock.calls[1][0].operation);
  });

  test("uses the selected operation factory lazily with the exact native policy and fresh request facts", async () => {
    const operations: OperationContext[] = [];
    const createOperation = vi.fn(async (policy: OperationPolicy) => {
      const operation = createOperationContext({ policy, clientIp: "198.51.100.14", getLocale: async () => "en" });
      operations.push(operation);
      return operation;
    });
    const { action, createContext, policy } = fixture({ createOperation });

    expect(createOperation).not.toHaveBeenCalled();
    expect(createContext).not.toHaveBeenCalled();
    expect(await action({ name: "first" })).toEqual({ data: { saved: 1 } });
    expect(await action({ name: "second" })).toEqual({ data: { saved: 1 } });

    expect(createOperation.mock.calls).toEqual([[policy], [policy]]);
    expect(createOperation.mock.calls[0][0]).toBe(policy);
    expect(operations[0]).not.toBe(operations[1]);
    expect(createContext.mock.calls.map(([input]) => input.operation)).toEqual(operations);
    expect(await operations[0].getClientIp?.()).toBe("198.51.100.14");
    expect(await operations[0].getLocale()).toBe("en");
    expect(requireCookieSession).not.toHaveBeenCalled();
    expect(createAnalytics).not.toHaveBeenCalled();
    expect(getCurrentSession).not.toHaveBeenCalled();
    expect(getAuthRequestHeaders).not.toHaveBeenCalled();
  });

  test("waits for the selected operation factory and does not acquire providers when it rejects", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const entered = Promise.withResolvers<void>();
    const context = Promise.withResolvers<OperationContext>();
    const createOperation = vi.fn((__policy: OperationPolicy) => {
      entered.resolve();
      return context.promise;
    });
    const onSuccess = vi.fn();
    const { action, handler, createContext } = fixture({ createOperation, onSuccess });

    const pending = action({ name: "value" });
    await Promise.race([entered.promise, pending]);
    const providersBeforeFailure = createContext.mock.calls.length;
    context.reject(new ActionError("FORBIDDEN", { key: "Client.Errors.notAuthorized" }));
    expect(await pending).toMatchObject({ serverError: { code: "FORBIDDEN" } });
    expect(providersBeforeFailure).toBe(0);
    expect(createOperation).toHaveBeenCalledOnce();
    expect(createContext).not.toHaveBeenCalled();
    expect(handler).not.toHaveBeenCalled();
    expect(onSuccess).not.toHaveBeenCalled();
  });

  test.each([
    { auth: "session", code: "NOT_AUTHORIZED" },
    { auth: "verified", code: "NOT_AUTHORIZED" },
    { auth: "admin", code: "FORBIDDEN" },
  ] as const)("an application without identity providers fails closed for $auth Actions", async ({ auth, code }) => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const contract = browserOperation({
      auth, serverAction: "fixture", browserAction: false, operationId: "saveUnselectedIdentityThing",
      input: z.object({ name: z.string().min(1).max(20) }), output: z.object({ saved: z.number().int() }),
    });
    const handler = vi.fn(() => ({ saved: 1 }));
    const procedure = implement(contract).$context<{ operation: OperationContext }>().use(operationMiddleware).handler(handler);
    const createOperation = vi.fn(async (policy: OperationPolicy) => createOperationContext({ policy, clientIp: null }));
    const createContext = vi.fn(({ operation }: { operation: OperationContext }) => ({ operation }));
    const onSuccess = vi.fn();
    const action = createContractAction({ procedure, createOperation, createContext, onSuccess });

    expect(await action({ name: "value" })).toMatchObject({ serverError: { code } });
    expect(createOperation).toHaveBeenCalledExactlyOnceWith(contract["~orpc"].meta);
    expect(createContext).not.toHaveBeenCalled();
    expect(handler).not.toHaveBeenCalled();
    expect(onSuccess).not.toHaveBeenCalled();
    expect(requireCookieSession).not.toHaveBeenCalled();
    expect(createAnalytics).not.toHaveBeenCalled();
    expect(getCurrentSession).not.toHaveBeenCalled();
    expect(getAuthRequestHeaders).not.toHaveBeenCalled();
  });

  test("waits for admission and never acquires context after a refusal", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const entered = Promise.withResolvers<void>();
    const admission = Promise.withResolvers<never>();
    vi.mocked(requireCookieSession).mockImplementationOnce(() => {
      entered.resolve();
      return admission.promise;
    });
    const contract = publicOperation({
      serverAction: "fixture", auth: "bearer", scope: "profile:write", audience: "account", sessionAuth: "required",
      operationId: "saveGuardedContractThing", method: "POST", path: "/guarded-contract-thing",
      input: z.object({ name: z.string().min(1).max(20) }),
      output: z.object({ saved: z.number().int() }),
    });
    const handler = vi.fn(() => ({ saved: 1 }));
    const procedure = implement(contract).$context<{ operation: OperationContext }>().use(operationMiddleware).handler(handler);
    const createContext = vi.fn(({ operation }: { operation: OperationContext }) => ({ operation }));
    const onSuccess = vi.fn();
    const action = createContractAction({ procedure, createOperation: createBrowserOperationContext, createContext, onSuccess });

    const pending = action({ name: "value" });
    await Promise.race([entered.promise, pending]);
    const contextsBeforeRefusal = createContext.mock.calls.length;
    admission.reject(new ActionError("NOT_AUTHORIZED", { key: "Client.Errors.notAuthenticated" }));
    const result = await pending;

    expect(contextsBeforeRefusal).toBe(0);
    expect(result.data).toBeUndefined();
    expect(result.serverError).toMatchObject({ code: "NOT_AUTHORIZED" });
    expect(requireCookieSession).toHaveBeenCalledOnce();
    expect(createContext).not.toHaveBeenCalled();
    expect(handler).not.toHaveBeenCalled();
    expect(onSuccess).not.toHaveBeenCalled();
  });

  test("reads cookie attribution with trusted identity through one lazy analytics instance per invocation", async () => {
    const firstReader = vi.fn(async () => ({ sourceSurface: "web", contextId: "first-context" }));
    const secondReader = vi.fn(async () => ({ sourceSurface: "web", contextId: "second-context" }));
    const actionReader = vi.fn();
    createAnalytics
      .mockReturnValueOnce({ request: { readAccountWorkspaceAttribution: firstReader, readActionAttribution: actionReader } })
      .mockReturnValueOnce({ request: { readAccountWorkspaceAttribution: secondReader, readActionAttribution: actionReader } });
    const { action, createContext } = fixture();
    await action({ name: "first" });
    await action({ name: "second" });
    expect(createAnalytics).not.toHaveBeenCalled();
    const firstOperation = createContext.mock.calls[0][0].operation;
    const secondOperation = createContext.mock.calls[1][0].operation;
    await expect(firstOperation.getAnalyticsAttribution({ userId: "trusted-first" })).resolves.toEqual({ sourceSurface: "web", contextId: "first-context" });
    await firstOperation.getAnalyticsAttribution({ userId: "trusted-first" });
    await expect(secondOperation.getAnalyticsAttribution({ userId: "trusted-second" })).resolves.toEqual({ sourceSurface: "web", contextId: "second-context" });
    expect(createAnalytics).toHaveBeenCalledTimes(2);
    expect(firstReader.mock.calls).toEqual([[{ userId: "trusted-first" }], [{ userId: "trusted-first" }]]);
    expect(secondReader).toHaveBeenCalledExactlyOnceWith({ userId: "trusted-second" });
    expect(actionReader).not.toHaveBeenCalled();
    expect(getCurrentSession).not.toHaveBeenCalled();
    expect(getAuthRequestHeaders).not.toHaveBeenCalled();
  });

  test("passes raw input to the native procedure when its schema changes the input type", async () => {
    const contract = publicOperation({
      serverAction: "fixture", auth: "none", operationId: "parseActionLength", method: "POST", path: "/parse-action-length",
      input: z.object({ value: z.string().min(1).max(20).transform((value) => value.length) }),
      output: z.object({ length: z.number().int() }),
    });
    const procedure = implement(contract).$context<{ operation: OperationContext; label: string }>().use(operationMiddleware)
      .handler(({ input, context }) => ({ length: input.value + context.label.length }));
    const createContext = vi.fn(async ({ operation }: { operation: OperationContext }) => ({ operation, label: "x" }));
    const action = createContractAction({ procedure, createOperation: createBrowserOperationContext, createContext });
    expect(await action({ value: "hello" })).toEqual({ data: { length: 6 } });
    expect(createContext).toHaveBeenCalledOnce();
  });

  test("completion receives the parsed input and native output after a successful write", async () => {
    const onSuccess = vi.fn();
    const { action, handler } = fixture({ onSuccess });
    expect(await action({ name: "saved" })).toEqual({ data: { saved: 1 } });
    expect(onSuccess).toHaveBeenCalledExactlyOnceWith({ input: { name: "saved" }, data: { saved: 1 }, operationId: "saveContractThing" });
    expect(handler.mock.invocationCallOrder[0]).toBeLessThan(onSuccess.mock.invocationCallOrder[0]);
  });

  test("a failed completion preserves the committed result and a refusal never completes", async () => {
    const onSuccess = vi.fn(async () => { throw new Error("refresh unavailable"); });
    const logged = vi.spyOn(console, "error").mockImplementation(() => {});
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const { action, handler } = fixture({ onSuccess });
    expect(await action({ name: "saved" })).toEqual({ data: { saved: 1 } });
    expect(logged).toHaveBeenCalledOnce();
    expect(logged.mock.calls[0][0]).toBe("app.invocation.fault");
    expect(JSON.parse(String(logged.mock.calls[0][1]))).toMatchObject({ operationId: "saveContractThing", phase: "response" });
    handler.mockImplementation(() => { throw new ActionError("NOT_FOUND", "missing"); });
    expect(await action({ name: "missing" })).toMatchObject({ serverError: { code: "NOT_FOUND" } });
    expect(onSuccess).toHaveBeenCalledOnce();
  });

  test("inherits one operation span and the contract identity through the real Action adapter", async () => {
    const { action } = fixture();
    expect(await action({ name: "value" })).toEqual({ data: { saved: 1 } });
    expect(spanNames).toEqual(["app.operation"]);
    expect(Object.fromEntries(attributes)).toEqual({
      "app.operation.id": "saveContractThing",
      "app.operation.surface": "public",
      "app.operation.transport": "action",
      "app.operation.outcome": "ok",
    });
    expect(fakeSpan.recordException).not.toHaveBeenCalled();
  });

  test("keeps a procedure's business refusal as an outcome", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const { action, handler } = fixture();
    handler.mockImplementation(() => { throw new ActionError("NOT_FOUND", "missing"); });
    expect(await action({ name: "value" })).toMatchObject({ serverError: { code: "NOT_FOUND" } });
    expect(attributes.get("app.operation.outcome")).toBe("NOT_FOUND");
    expect(fakeSpan.recordException).not.toHaveBeenCalled();
  });

  test("records output validation failure without the returned value or its validation cause", async () => {
    const logged = vi.spyOn(console, "error").mockImplementation(() => {});
    const { action, handler } = fixture();
    handler.mockReturnValue({ saved: Number.NaN, privateValue: "private-output" });
    expect(await action({ name: "value" })).toMatchObject({ serverError: { code: "INTERNAL_SERVER_ERROR" } });
    expect(fakeSpan.recordException).toHaveBeenCalledOnce();
    expect(JSON.stringify(fakeSpan.recordException.mock.calls)).not.toContain("private-output");
    expect(JSON.stringify(logged.mock.calls)).not.toContain("private-output");
    expect(logged).toHaveBeenCalledOnce();
    expect(logged.mock.calls[0][0]).toBe("app.invocation.fault");
    expect(JSON.parse(String(logged.mock.calls[0][1]))).not.toHaveProperty("cause");
  });
});
