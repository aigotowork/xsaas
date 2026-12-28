/** @aiPurpose Pin HTTP admission precedence and request-body preservation independently of operation decoding. */
import { expect, test, vi } from "vitest";
import type { OperationHttpPolicy } from "@xsaas/saas-server/contracts/operation-policy.ts";

vi.mock("server-only", () => ({}));
const { enforceHttpRequestPolicy } = await import("./request-policy");

const REQUEST_URL = "https://api.example.test/operation";

test("an absent policy leaves the body untouched", async () => {
  const request = new Request(REQUEST_URL, { method: "POST", body: "input" });
  await enforceHttpRequestPolicy({ request });
  expect(await request.text()).toBe("input");
});

test("bearer rejection precedes origin and body policy", async () => {
  const request = new Request(REQUEST_URL, { method: "POST", headers: { authorization: "", origin: "https://foreign.example.test" }, body: "input" });
  await expect(enforceHttpRequestPolicy({ request, policy: { rejectAuthorization: true, sameOrigin: "required", maxBodyBytes: 0 } })).rejects.toMatchObject({ code: "INPUT_PARSE_ERROR", message: "This endpoint does not accept bearer authorization." });
  expect(request.bodyUsed).toBe(false);
});

test.each<{ sameOrigin: NonNullable<OperationHttpPolicy["sameOrigin"]>; headers: Record<string, string>; admitted: boolean }>([
  { sameOrigin: "required", headers: {}, admitted: false },
  { sameOrigin: "required", headers: { origin: new URL(REQUEST_URL).origin }, admitted: true },
  { sameOrigin: "when-present", headers: {}, admitted: true },
  { sameOrigin: "when-present", headers: { cookie: "session=present" }, admitted: false },
  { sameOrigin: "when-present", headers: { origin: "https://foreign.example.test" }, admitted: false },
  { sameOrigin: "when-present", headers: { origin: "null" }, admitted: false },
  { sameOrigin: "when-present", headers: { origin: new URL(REQUEST_URL).origin, "sec-fetch-site": "cross-site" }, admitted: false },
  { sameOrigin: "when-present", headers: { cookie: "", origin: new URL(REQUEST_URL).origin }, admitted: true },
])("same-origin mode $sameOrigin admits headers $headers: $admitted", async ({ sameOrigin, headers, admitted }) => {
  const request = new Request(REQUEST_URL, { method: "POST", headers });
  const admission = enforceHttpRequestPolicy({ request, policy: { sameOrigin } });
  if (admitted) {
    await expect(admission).resolves.toBeUndefined();
  } else {
    await expect(admission).rejects.toMatchObject({ code: "FORBIDDEN", message: "A same-origin request is required." });
  }
});

test("origin rejection precedes JSON MIME validation", async () => {
  const request = new Request(REQUEST_URL, { method: "POST", body: "input" });
  await expect(enforceHttpRequestPolicy({ request, policy: { sameOrigin: "required", maxBodyBytes: 1 } })).rejects.toMatchObject({ code: "FORBIDDEN" });
  expect(request.bodyUsed).toBe(false);
});

test("JSON MIME validation precedes size rejection", async () => {
  const request = new Request(REQUEST_URL, { method: "POST", headers: { "content-type": "text/plain" }, body: "oversized" });
  await expect(enforceHttpRequestPolicy({ request, policy: { maxBodyBytes: 1 } })).rejects.toMatchObject({ code: "UNSUPPORTED_MEDIA_TYPE" });
});

test("body policy preserves JSON decoding for the native handler", async () => {
  const body = "{ invalid JSON";
  const request = new Request(REQUEST_URL, { method: "POST", headers: { "content-type": "Application/JSON; charset=utf-8" }, body });
  await enforceHttpRequestPolicy({ request, policy: { maxBodyBytes: new TextEncoder().encode(body).length } });
  expect(await request.text()).toBe(body);
});

test("size refusal precedes invalid UTF-8", async () => {
  const request = new Request(REQUEST_URL, { method: "POST", headers: { "content-type": "application/json" }, body: new Uint8Array([0xff, 0xff]) });
  await expect(enforceHttpRequestPolicy({ request, policy: { maxBodyBytes: 1 } })).rejects.toMatchObject({ code: "PAYLOAD_TOO_LARGE" });
});

test("a bounded invalid UTF-8 body retains its distinct refusal", async () => {
  const request = new Request(REQUEST_URL, { method: "POST", headers: { "content-type": "application/json" }, body: new Uint8Array([0xff]) });
  await expect(enforceHttpRequestPolicy({ request, policy: { maxBodyBytes: 1 } })).rejects.toMatchObject({ code: "INPUT_PARSE_ERROR", message: "The body must be valid UTF-8." });
});

test("RPC uploads retain binary bytes for the native multipart decoder", async () => {
  const form = new FormData();
  form.set("image", new File([new Uint8Array([0xff, 0xd8, 0xff])], "image.jpg", { type: "image/jpeg" }));
  const request = new Request(REQUEST_URL, { method: "POST", body: form });
  await enforceHttpRequestPolicy({ request, policy: { bodyType: "rpc", maxBodyBytes: 4096 } });
  const decoded = await request.formData();
  const image = decoded.get("image");
  if (!(image instanceof File)) {
    throw new Error("Native multipart decoding must retain the file.");
  }
  expect(await image.arrayBuffer()).toEqual(new Uint8Array([0xff, 0xd8, 0xff]).buffer);
});

test("RPC uploads still enforce streamed byte limits before native decoding", async () => {
  const form = new FormData();
  form.set("image", new File([new Uint8Array(1024)], "image.bin"));
  const request = new Request(REQUEST_URL, { method: "POST", body: form });
  await expect(enforceHttpRequestPolicy({ request, policy: { bodyType: "rpc", maxBodyBytes: 64 } })).rejects.toMatchObject({ code: "PAYLOAD_TOO_LARGE" });
  expect(request.bodyUsed).toBe(false);
});

test("ordinary JSON operations cannot opt into multipart merely by changing their content type", async () => {
  const request = new Request(REQUEST_URL, { method: "POST", body: new FormData() });
  await expect(enforceHttpRequestPolicy({ request, policy: { maxBodyBytes: 4096 } })).rejects.toMatchObject({ code: "UNSUPPORTED_MEDIA_TYPE" });
});
