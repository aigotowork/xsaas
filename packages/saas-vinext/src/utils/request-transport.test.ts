/** @aiPurpose Preserve fresh auth cookies and native cookie attributes at the framework transport boundary. */
import { beforeEach, expect, test, vi } from "vitest";

vi.mock("server-only", () => ({}));
const request = vi.hoisted(() => ({ headers: vi.fn(), cookies: vi.fn(), set: vi.fn(), toString: vi.fn() }));
vi.mock("next/headers", () => ({ headers: request.headers, cookies: request.cookies }));

import { applyFrameworkResponseHeaders, readFrameworkRequestHeaders, runWithFrameworkRequest } from "./request-transport.ts";
import { readRequestTransportHeaders, applyRequestTransportHeaders, hasRequestTransport } from "@xsaas/saas-server/runtime/utils/http/request-transport.ts";
import { hasRequestReadScope, readInRequestScope, runWithRequestReadScope } from "@xsaas/saas-cloudflare/runtime/request-read-scope.ts";

beforeEach(() => {
  vi.resetAllMocks();
  request.cookies.mockResolvedValue({ set: request.set, toString: request.toString });
});

test("whole framework invocation includes deferred headers and completion; POST masks inherited readonly memoization", async () => {
  const readKey = Symbol("fixture");
  request.headers.mockResolvedValue(new Headers());
  request.toString.mockReturnValue("session=current");
  await runWithRequestReadScope({ method: "GET", run: async () => {
    const original = readInRequestScope({ key: readKey, read: () => ({}) });
    await runWithFrameworkRequest({ method: "POST", run: async () => {
      expect(hasRequestTransport()).toBe(true);
      expect(hasRequestReadScope()).toBe(false);
      expect(readInRequestScope({ key: readKey, read: () => ({}) })).not.toBe(original);
      await Promise.resolve();
      expect((await readRequestTransportHeaders()).get("cookie")).toBe("session=current");
      await applyRequestTransportHeaders(new Headers({ "set-cookie": "completion=1; Path=/" }));
    } });
    expect(readInRequestScope({ key: readKey, read: () => ({}) })).toBe(original);
  } });
  expect(request.set).toHaveBeenCalledExactlyOnceWith("completion", "1", expect.objectContaining({ path: "/" }));
  expect(hasRequestTransport()).toBe(false);
});

test("framework rendering retains the native refusal of cookie writes", async () => {
  const refusal = new Error("Cookies can only be modified in a Server Action or Route Handler");
  request.set.mockImplementation(() => { throw refusal; });
  await expect(runWithFrameworkRequest({ method: "GET", run: () => applyRequestTransportHeaders(new Headers({ "set-cookie": "session=invalid" })) })).rejects.toBe(refusal);
});

test("header snapshots include cookies from the latest native mutation without changing inbound headers", async () => {
  const inbound = new Headers({ cookie: "session=old", "user-agent": "fixture" });
  request.headers.mockResolvedValue(inbound);
  request.toString.mockReturnValueOnce("session=fresh").mockReturnValueOnce("session=newer");
  const first = await readFrameworkRequestHeaders();
  const next = await readFrameworkRequestHeaders();
  expect(first.get("cookie")).toBe("session=fresh");
  expect(next.get("cookie")).toBe("session=newer");
  expect(first.get("user-agent")).toBe("fixture");
  expect(inbound.get("cookie")).toBe("session=old");
});

test("separate cookies retain security, scope and expiry attributes through native conversion", async () => {
  const response = new Headers();
  response.append("set-cookie", "session=fresh; Path=/; HttpOnly; Secure; SameSite=Lax");
  response.append("set-cookie", "old_session=; Path=/account; Max-Age=0; Domain=example.com");
  await applyFrameworkResponseHeaders(response);
  expect(request.set).toHaveBeenNthCalledWith(1, "session", "fresh", expect.objectContaining({
    path: "/", httpOnly: true, secure: true, sameSite: "lax",
  }));
  expect(request.set).toHaveBeenNthCalledWith(2, "old_session", "", expect.objectContaining({
    path: "/account", maxAge: 0, domain: "example.com",
  }));
});

test("an Expires comma does not join one cookie to another and responses without cookies add nothing", async () => {
  const response = new Headers();
  response.append("set-cookie", "first=one; Expires=Wed, 01 Jan 2031 00:00:00 GMT; Path=/");
  response.append("set-cookie", "second=two; Path=/");
  await applyFrameworkResponseHeaders(response);
  expect(request.set).toHaveBeenCalledTimes(2);
  expect(request.set).toHaveBeenNthCalledWith(1, "first", "one", expect.objectContaining({ expires: new Date("2031-01-01T00:00:00Z") }));
  expect(request.set).toHaveBeenNthCalledWith(2, "second", "two", expect.objectContaining({ path: "/" }));
  await applyFrameworkResponseHeaders(new Headers());
  expect(request.set).toHaveBeenCalledTimes(2);
});
