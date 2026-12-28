/** @aiPurpose Pin native Sandbox command identity, response admission and exact Checkout handoff evidence. */
import { StandardRPCJsonSerializer, StandardRPCSerializer } from "@orpc/client/standard";
import { expect, test } from "vitest";
import { browserRpcSerialization } from "@xsaas/saas-server/contracts/browser-rpc-serialization.ts";
import { matchesSandboxCheckoutNavigation, readSandboxCheckoutCommand, readSandboxCheckoutResult,
  withinSandboxCheckoutDeadline } from "@xsaas/app/tests/e2e/promotion-sandbox-rpc.ts";

const codec = new StandardRPCSerializer(new StandardRPCJsonSerializer(browserRpcSerialization));
const workspaceId = "sandbox-workspace";
const productRef = { id: "sandbox-product", revision: 2 };
const originalRequestKey = "original-checkout-request";
const command = { productRef, quantity: 1, requestKey: originalRequestKey, resource: undefined,
  discount: { code: "ORIGINAL-CODE", campaignId: undefined } };
const selection = { workspaceId, productRef, originalRequestKey };
const pending = { purchaseId: "original-purchase", payment: "pending", url: "https://checkout.stripe.com/c/pay/cs_test_original#handoff" };

test("native envelope preserves the submitted command and original replay identity without filling fields", () => {
  const body = JSON.parse(JSON.stringify(codec.serialize({ params: { teamId: workspaceId }, body: command })));
  const observed = readSandboxCheckoutCommand({ ...selection, body });
  expect(observed).toEqual({ workspaceId, ...command });
  expect(Object.hasOwn(observed, "resource")).toBe(true);
  expect(Object.hasOwn(observed.discount ?? {}, "campaignId")).toBe(true);
});

test.each([
  { params: { teamId: "other-workspace" }, body: command },
  { params: { teamId: workspaceId }, body: { ...command, productRef: { ...productRef, id: "other-product" } } },
  { params: { teamId: workspaceId }, body: { ...command, productRef: { ...productRef, revision: 3 } } },
  { params: { teamId: workspaceId }, body: { ...command, quantity: 2 } },
  { params: { teamId: workspaceId }, body: { ...command, resource: { kind: "document", id: "other-target" } } },
  { params: { teamId: workspaceId }, body: { ...command, requestKey: "rotated-request-key" } },
  { params: { teamId: workspaceId }, body: { ...command, requestKey: "" } },
  { params: { teamId: workspaceId }, body: { ...command, unexpected: true } },
])("rejects a command that changes the native selection or replay key: %j", (input) => {
  expect(() => readSandboxCheckoutCommand({ ...selection, body: codec.serialize(input) }))
    .toThrow("sandbox_checkout_original_command_mismatch");
});

test.each([null, [], [{ workspaceId, ...command }], { params: { teamId: workspaceId }, body: command }])(
  "rejects malformed envelopes and removed framework Action payloads: %j", (body) => {
    expect(() => readSandboxCheckoutCommand({ ...selection, body })).toThrow("sandbox_checkout_original_command_mismatch");
  },
);

test.each([pending, { ...pending, payment: "paid", url: null }])("decodes the actual native success without an Action result wrapper: %j", (data) => {
  expect(readSandboxCheckoutResult({ status: 200, contentType: "application/json; charset=utf-8", text: JSON.stringify(codec.serialize(data)) }))
    .toEqual({ kind: "success", data });
});

test("only a schema-valid Problem with an HTTP refusal can establish refusal evidence", () => {
  const text = JSON.stringify({ code: "CONFLICT", detail: "Original checkout is not confirmed", reason: "operationConflict" });
  expect(readSandboxCheckoutResult({ status: 409, contentType: "application/problem+json", text })).toEqual({ kind: "refusal" });
  expect(() => readSandboxCheckoutResult({ status: 200, contentType: "application/problem+json", text })).toThrow("sandbox_checkout_unexpected_response");
  expect(() => readSandboxCheckoutResult({ status: 409, contentType: "application/json", text })).toThrow("sandbox_checkout_unexpected_response");
  expect(() => readSandboxCheckoutResult({ status: 409, contentType: "application/problem+json", text: "{}" })).toThrow("sandbox_checkout_unexpected_response");
});

test.each([
  { status: 200, contentType: "text/html", text: "<html>Login</html>" },
  { status: 200, contentType: "application/json", text: '{"json":' },
  { status: 200, contentType: "application/json", text: JSON.stringify(pending) },
  { status: 200, contentType: "application/json", text: JSON.stringify(codec.serialize({ data: pending })) },
  { status: 200, contentType: "application/json", text: JSON.stringify(codec.serialize({ ...pending, payment: "unknown" })) },
  { status: 500, contentType: "application/json", text: JSON.stringify(codec.serialize(pending)) },
])("rejects incomplete, wrapped, malformed or non-success native responses: %j", (response) => {
  expect(() => readSandboxCheckoutResult(response)).toThrow(/sandbox_checkout_(?:invalid_response_body|unexpected_response)/);
});

test("Checkout navigation matches the returned session including query, with fragments absent from network requests", () => {
  const expected = `${pending.url.split("#")[0]}?return=original#handoff`;
  expect(matchesSandboxCheckoutNavigation({ expected, actual: expected.split("#", 1).join("") })).toBe(true);
  for (const actual of ["https://checkout.stripe.com/c/pay/another-session?return=original", "https://checkout.stripe.com/c/pay/cs_test_original?return=other",
    "http://checkout.stripe.com/c/pay/cs_test_original?return=original", "https://checkout.stripe.com.evil.invalid/c/pay/cs_test_original?return=original"]) {
    expect(matchesSandboxCheckoutNavigation({ expected, actual })).toBe(false);
  }
  expect(matchesSandboxCheckoutNavigation({ expected: "https://user:secret@checkout.stripe.com/c/pay/original", actual: "https://user:secret@checkout.stripe.com/c/pay/original" })).toBe(false);
});

test("an exhausted original deadline cannot be renewed by an already resolved observation", async () => {
  await expect(withinSandboxCheckoutDeadline({ deadline: Date.now() - 1, promise: Promise.resolve("headers") }))
    .rejects.toThrow("sandbox_checkout_original_deadline_exhausted");
});
