/** @aiPurpose Verify share-link retention, explicit precedence and matching cookie/KV expiry. */
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { runWithFrameworkRequest } from "@xsaas/saas-vinext/utils/request-transport.ts";
import { createPromotionReferralCandidates } from "../request-candidate";
import { createWebReferralCandidateStore } from "@xsaas/saas-server/composition/promotion/referral-candidates.ts";
import { REFERRAL_CANDIDATE_TTL_SECONDS } from "../rules";

const runtime = vi.hoisted(() => ({
  cookie: undefined as string | undefined,
  set: vi.fn(),
  put: vi.fn(),
  read: vi.fn(),
  isLive: vi.fn(async (__input: { code: string }) => true),
}));
vi.mock("server-only", () => ({}));
vi.mock("next/headers", () => ({ headers: async () => new Headers(), cookies: async () => ({ toString: () => "", get: () => runtime.cookie ? { value: runtime.cookie } : undefined, set: runtime.set }) }));
vi.mock("@xsaas/saas-server/runtime/utils/http/cookie-security.ts", () => ({ shouldUseSecureCookies: async () => true }));
vi.mock("@xsaas/saas-cloudflare/runtime/kv-record.ts", () => ({ putHashedRecord: runtime.put, readHashedRecord: runtime.read }));
const candidates = createPromotionReferralCandidates({ codes: { isLiveCode: runtime.isLive }, store: createWebReferralCandidateStore({ readToken: async () => runtime.cookie }), now: Date.now });

beforeEach(() => {
  runtime.cookie = undefined;
  runtime.isLive.mockResolvedValue(true);
});
afterEach(() => {
  vi.clearAllMocks();
});

test("share candidate uses an opaque secure cookie and the same bounded KV TTL", async () => {
  await expect(capture({ code: "valid-code" })).resolves.toBe(true);
  expect(runtime.put).toHaveBeenCalledWith(expect.objectContaining({
    expirationTtlSeconds: REFERRAL_CANDIDATE_TTL_SECONDS,
    payload: { code: "valid-code", capturedAt: expect.any(Number) },
  }));
  const write = runtime.put.mock.calls[0][0];
  expect(write.deriveKey("hash")).toBe("promotion:referral-candidate:hash");
  expect(runtime.set).toHaveBeenCalledWith("promotion_referral", write.secret, {
    httpOnly: true, secure: true, sameSite: "lax", path: "/", maxAge: REFERRAL_CANDIDATE_TTL_SECONDS,
  });
  expect(write.secret).not.toBe("valid-code");
});

test("subsequent links preserve the first still-valid candidate", async () => {
  runtime.cookie = "a".repeat(43);
  runtime.read.mockResolvedValue({ status: "valid", payload: { code: "first-link", capturedAt: Date.now() } });
  await capture({ code: "second-link" });
  expect(runtime.put).not.toHaveBeenCalled();
  expect(runtime.set).not.toHaveBeenCalled();
  await expect(candidates.read()).resolves.toBe("first-link");
});

test("explicit input bypasses browser KV, while explicit capture can replace a link", async () => {
  runtime.cookie = "a".repeat(43);
  await expect(candidates.read({ explicitCode: "explicit" })).resolves.toBe("explicit");
  expect(runtime.read).not.toHaveBeenCalled();
  await capture({ code: "explicit", explicit: true });
  expect(runtime.put).toHaveBeenCalledWith(expect.objectContaining({ payload: { code: "explicit", capturedAt: expect.any(Number) } }));
});

test("native auth headers supply their own candidate without App Router cookies", async () => {
  runtime.cookie = "invalid-app-router-cookie";
  const token = "b".repeat(43);
  runtime.read.mockResolvedValue({ status: "valid", payload: { code: "native-link", capturedAt: Date.now() } });
  await expect(headerCandidates(new Headers({ cookie: `unrelated=1; promotion_referral=${token}` })).read()).resolves.toBe("native-link");
  expect(runtime.read).toHaveBeenCalledWith(expect.objectContaining({ secret: token }));
  runtime.read.mockClear();
  runtime.cookie = "a".repeat(43);
  await expect(headerCandidates(new Headers()).read()).resolves.toBeNull();
  expect(runtime.read).not.toHaveBeenCalled();
});

test("a revoked first link may be replaced, and malformed or invalid links never set cookies", async () => {
  runtime.cookie = "a".repeat(43);
  runtime.read.mockResolvedValue({ status: "valid", payload: { code: "revoked", capturedAt: Date.now() } });
  runtime.isLive.mockImplementation(async ({ code }: { code: string }) => code !== "revoked");
  await capture({ code: "replacement" });
  expect(runtime.put).toHaveBeenCalledTimes(1);
  runtime.put.mockClear();
  runtime.set.mockClear();
  await expect(capture({ code: "invalid!" })).resolves.toBe(false);
  await expect(capture({ code: "revoked" })).resolves.toBe(false);
  expect(runtime.put).not.toHaveBeenCalled();
  expect(runtime.set).not.toHaveBeenCalled();
});

test("expired and malformed browser tokens do not supply attribution", async () => {
  runtime.cookie = "a".repeat(43);
  runtime.read.mockResolvedValue({ status: "expired" });
  await expect(candidates.read()).resolves.toBeNull();
  runtime.cookie = "invalid-cookie";
  runtime.read.mockClear();
  await expect(candidates.read()).resolves.toBeNull();
  expect(runtime.read).not.toHaveBeenCalled();
});

function headerCandidates(headers: Headers) {
  return createPromotionReferralCandidates({
    codes: { isLiveCode: runtime.isLive },
    store: createWebReferralCandidateStore({ headers, readToken: async () => { throw new Error("Explicit Headers must not read App Router cookies"); } }),
    now: Date.now,
  });
}

function capture(input: Parameters<typeof candidates.capture>[0]) {
  return runWithFrameworkRequest({ method: "GET", run: () => candidates.capture(input) });
}
