import { ORPCError } from "@orpc/client";
import { afterEach, expect, test, vi } from "vitest";
import { browserDiagnosticStack, reportBrowserFault } from "./browser-diagnostics";

afterEach(() => vi.restoreAllMocks());

test("handled transport errors do not become another route fault; refusals and cancellation stay silent", () => {
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  for (const error of [
    new ORPCError("INTERNAL_SERVER_ERROR", { data: { requestId: "server-issued", diagnosticReported: true } }),
    new ORPCError("FORBIDDEN"),
    new DOMException("cancelled", "AbortError"),
  ]) {
    reportBrowserFault({ error, source: "route" });
  }
  expect(log).not.toHaveBeenCalled();
});

test("a swallowed render/module failure preserves code locations without arbitrary error content", () => {
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  const error = Object.assign(new Error("private-user-value"), { token: "private-secret" });
  error.stack = "Error: private-user-value\n    at render (https://app.test/_next/static/chunks/D2XT6vNp.js?token=private-secret:12:4)";
  reportBrowserFault({ error, source: "route" });
  expect(log).toHaveBeenCalledOnce();
  const output = JSON.stringify(log.mock.calls);
  expect(output).toContain("12:4");
  expect(output).toContain("/_next/static/chunks/D2XT6vNp.js");
  expect(output).not.toMatch(/private-user-value|private-secret|https:\/\//);
});

test("native and dev code resources keep distinct lookup locations while page and unknown URLs are omitted", () => {
  const stack = [
    "Error: secret-input",
    "    at https://host.test/_next/static/chunks/D2XT6vNp.js:12:4",
    "    at https://host.test/_next/static/chunks/DR7YF2gx.js?token=secret-query:35:8",
    "    at http://127.0.0.1:4311/@fs/private/worktree/packages/saas-client/src/runtime/browser-http-client.ts?t=private-time:16:28",
    "    at http://127.0.0.1:4311/@fs/private/worktree/apps/starter/.cache/client-vite/deps/@orpc_client_fetch.js?v=private-hash:27:85",
    "    at https://host.test/dashboard/users/private-user:1:2",
    "    at https://unknown.test/private-user.js:3:4",
  ].join("\n");
  const projected = browserDiagnosticStack(stack);
  expect(projected).toBe([
    "    at /_next/static/chunks/D2XT6vNp.js:12:4",
    "    at /_next/static/chunks/DR7YF2gx.js:35:8",
    "    at /packages/saas-client/src/runtime/browser-http-client.ts:16:28",
    "    at /apps/starter/.cache/client-vite/deps/@orpc_client_fetch.js:27:85",
  ].join("\n"));
  expect(projected).not.toMatch(/secret|private|https?:|127\.0/);
  expect(browserDiagnosticStack(projected)).toBe(projected);
});
