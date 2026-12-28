import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { ActionError } from "@xsaas/saas-server/contracts/action-error.ts";

// A page render that awaits a server action must distinguish "your session is gone" from every
// other failure. Conflating them sent a signed-in user to `/sign-in` whenever the settings rate
// limit was exhausted, which reads as a broken session rather than a throttled request.

const { redirectToSignInMock, authorize, spanAttributes, fakeSpan } = vi.hoisted(() => {
  const attributes = new Map<string, unknown>();
  return {
    redirectToSignInMock: vi.fn(),
    authorize: vi.fn(),
    spanAttributes: attributes,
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

vi.mock("server-only", () => ({}));
vi.mock("@xsaas/saas-vinext/utils/auth-redirect.ts", () => ({ redirectToSignIn: redirectToSignInMock }));
vi.mock("cloudflare:workers", async (importOriginal) => ({
  ...await importOriginal<object>(),
  tracing: { enterSpan: (_name: string, run: (span: typeof fakeSpan) => unknown) => run(fakeSpan) },
}));
vi.mock("@xsaas/saas-vinext/actions/application-operation-context.ts", () => ({ createBrowserOperationContext: async () => ({ authorize }) }));
vi.mock("@xsaas/saas-vinext/i18n/server.ts", () => ({
  translateMessage: async ({ key }: { key: string }) => key,
  getMessages: async () => ({ unexpected: () => "unexpected" }),
}));

const { resolvePageAction, resolvePageRead } = await import("@xsaas/saas-vinext/utils/page-action-result.ts");

beforeEach(() => {
  redirectToSignInMock.mockReset();
  authorize.mockReset();
  spanAttributes.clear();
  fakeSpan.recordException.mockClear();
  // `redirectToSignIn` never returns in the app; throwing mirrors that and keeps a missed
  // redirect from silently falling through to the assertions below.
  redirectToSignInMock.mockImplementation(() => {
    throw new Error("REDIRECTED");
  });
});

afterEach(() => vi.restoreAllMocks());

describe("resolvePageAction", () => {
  test("returns the action data on success", async () => {
    await expect(resolvePageAction({ data: [{ id: "key_1" }] })).resolves.toEqual({
      ok: true,
      data: [{ id: "key_1" }],
    });
    expect(redirectToSignInMock).not.toHaveBeenCalled();
  });

  test("redirects to sign-in only when the caller is unauthenticated", async () => {
    await expect(
      resolvePageAction({ serverError: { code: "NOT_AUTHORIZED", message: "nope" } }),
    ).rejects.toThrow("REDIRECTED");

    expect(redirectToSignInMock).toHaveBeenCalledTimes(1);
  });

  test("hands a rate limit back to the page with its message intact", async () => {
    const outcome = await resolvePageAction({
      serverError: { code: "RATE_LIMITED", message: "Rate limit exceeded. Try again in 3 minutes." },
    });

    // The retry window is the whole value of the message — it must survive to the rendered page.
    expect(outcome).toEqual({
      ok: false,
      code: "RATE_LIMITED",
      message: "Rate limit exceeded. Try again in 3 minutes.",
    });
    expect(redirectToSignInMock).not.toHaveBeenCalled();
  });

  test.each(["FORBIDDEN", "NOT_FOUND", "INTERNAL_SERVER_ERROR"])(
    "hands a %s failure back to the page instead of redirecting to sign-in",
    async (code) => {
      const outcome = await resolvePageAction({ serverError: { code, message: `failed: ${code}` } });

      expect(outcome).toEqual({ ok: false, code, message: `failed: ${code}` });
      expect(redirectToSignInMock).not.toHaveBeenCalled();
    },
  );

  test("throws rather than redirecting when an action resolves with neither data nor error", async () => {
    await expect(resolvePageAction({})).rejects.toThrow(/without data/);
    expect(redirectToSignInMock).not.toHaveBeenCalled();
  });
});

const readOperation = {
  "~orpc": {
    meta: { auth: "none", scope: null, audience: "any", serverAction: false },
    route: { operationId: "listMySessions" },
  },
} as const;

describe("resolvePageRead tracing", () => {
  test("uses the contract operation identity and authorizes before reading", async () => {
    const read = vi.fn(async () => {
      expect(authorize).toHaveBeenCalledOnce();
      return [{ id: "session" }];
    });
    expect(await resolvePageRead({ operation: readOperation, read })).toEqual({ ok: true, data: [{ id: "session" }] });
    expect(Object.fromEntries(spanAttributes)).toEqual({
      "app.operation.id": "listMySessions",
      "app.operation.surface": "public",
      "app.operation.transport": "rsc",
      "app.operation.outcome": "ok",
    });
    expect(fakeSpan.recordException).not.toHaveBeenCalled();
  });

  test("keeps an admission refusal out of exception events and never calls the read", async () => {
    authorize.mockRejectedValue(new ActionError("FORBIDDEN", "denied"));
    const read = vi.fn();
    expect(await resolvePageRead({ operation: readOperation, read })).toEqual({ ok: false, code: "FORBIDDEN", message: "denied" });
    expect(read).not.toHaveBeenCalled();
    expect(spanAttributes.get("app.operation.outcome")).toBe("FORBIDDEN");
    expect(fakeSpan.recordException).not.toHaveBeenCalled();
  });

  test("records an internal read failure once while retaining the page's error result", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const failure = new Error("read unavailable");
    const read = vi.fn().mockRejectedValue(failure);
    expect(await resolvePageRead({ operation: readOperation, read })).toEqual({ ok: false, code: "INTERNAL_SERVER_ERROR", message: "unexpected" });
    expect(spanAttributes.get("app.operation.outcome")).toBe("INTERNAL_SERVER_ERROR");
    expect(fakeSpan.recordException).toHaveBeenCalledExactlyOnceWith({ name: failure.name, message: failure.message, stack: failure.stack });
  });
});
