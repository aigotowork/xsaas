/** @aiPurpose Keep expected-refusal credit narrower than the normal browser error verdict. */
import { expect, test } from "vitest";
import { StandardRPCJsonSerializer, StandardRPCSerializer } from "@orpc/client/standard";
import { identityContract } from "@xsaas/saas-server/contracts/browser/identity.ts";
import { browserRpcSerialization } from "@xsaas/saas-server/contracts/browser-rpc-serialization.ts";
import { createAppRefusalObserver } from "../../apps/starter/tests/e2e/app-refusal-observer";

const codec = new StandardRPCSerializer(new StandardRPCJsonSerializer(browserRpcSerialization));
const reason = "Client.Auth.SignIn.errorInvalidCredentials";
const problem = { code: "NOT_AUTHORIZED", detail: "Refused", reason };

function fixture() {
  const observer = createAppRefusalObserver({ origin: "https://fixture.example.test", operation: identityContract.signIn,
    status: 401, code: problem.code, reason });
  const identity = {
    url: () => observer.url, method: () => "POST", resourceType: () => "fetch",
    postDataJSON: () => codec.serialize({ email: "fixture@example.test", password: "fixture-password-strong" }),
  };
  const request = { identity, mainFrame: true };
  const response = { identity, actualStatus: 401, contentType: "application/problem+json; charset=utf-8", body: problem };
  return { observer, request, response };
}

test.each(["console-first", "response-first"])("credits only one validated refusal, %s", (order) => {
  const { observer, request, response } = fixture();
  observer.request(request);
  if (order === "response-first") {
    observer.response(response);
  }
  const credit = observer.console({ target: observer.url, actualStatus: 401, nativeResource: true });
  expect(credit?.()).toBe(false);
  if (order === "console-first") {
    observer.response(response);
  }
  observer.verify();
  expect(credit?.()).toBe(true);
});

test.each(["method", "frame", "resource", "input", "duplicate", "path", "missing"])("rejects %s request evidence", (kind) => {
  const { observer, request, response } = fixture();
  if (kind !== "missing") {
    const identity = {
      ...request.identity,
      method: () => kind === "method" ? "GET" : "POST",
      resourceType: () => kind === "resource" ? "xhr" : "fetch",
      url: () => kind === "path" ? `${observer.url}-other` : observer.url,
      postDataJSON: kind === "input" ? () => ({ malformed: true }) : request.identity.postDataJSON,
    };
    observer.request({ identity, mainFrame: kind !== "frame" });
    // Keep response correlation to this exact request; admission failures must stand independently.
    response.identity = identity;
  }
  if (kind === "duplicate") {
    observer.request({ ...request, identity: { ...request.identity } });
  }
  observer.response(response);
  expect(() => observer.verify()).toThrow("Expected one canonical");
});

test.each(["status", "success", "500", "code", "reason", "schema", "media", "missing", "identity", "network"])("rejects %s response evidence", (kind) => {
  const { observer, request, response } = fixture();
  observer.request(request);
  if (kind !== "missing") {
    observer.response({ ...response, identity: kind === "identity" ? { ...request.identity } : response.identity,
      actualStatus: kind === "500" ? 500 : kind === "success" ? 200 : kind === "status" ? 403 : 401,
      contentType: kind === "media" ? "application/json" : response.contentType,
      body: kind === "schema" ? { code: "NOT_AUTHORIZED" }
        : { ...problem, code: kind === "code" ? "FORBIDDEN" : problem.code, reason: kind === "reason" ? "other" : reason } });
  }
  if (kind === "network") {
    observer.failed({ identity: request.identity });
  }
  const credit = observer.console({ target: observer.url, actualStatus: 401, nativeResource: true });
  expect(() => observer.verify()).toThrow("Expected one canonical");
  expect(credit?.()).toBe(false);
});

test("never credits unrelated resource errors, JavaScript/page/crash/network errors or duplicate console emissions", () => {
  const { observer, request, response } = fixture();
  observer.request(request);
  observer.response(response);
  observer.verify();
  expect(observer.console({ target: `${observer.url}-other`, actualStatus: 401, nativeResource: true })).toBeUndefined();
  expect(observer.console({ target: observer.url, actualStatus: 500, nativeResource: true })).toBeUndefined();
  expect(observer.console({ target: observer.url, actualStatus: 401, nativeResource: false })).toBeUndefined();
  const first = observer.console({ target: observer.url, actualStatus: 401, nativeResource: true });
  expect(first?.()).toBe(true);
  observer.console({ target: observer.url, actualStatus: 401, nativeResource: true });
  expect(first?.()).toBe(false);
  expect(() => observer.verify()).toThrow("Expected one canonical");
});
