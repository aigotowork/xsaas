/** @aiPurpose Keep unavailable challenge verification distinct from a rejected challenge. */
import { afterEach, expect, test, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@xsaas/app/config/flags.ts", () => ({ isTurnstileEnabled: () => true }));
vi.mock("@xsaas/app/config/server.ts", () => ({
  getServerConfig: () => ({ turnstile: { secretKey: "test-secret" } }),
}));

const { validateTurnstileToken } = await import("./validate-captcha");

afterEach(() => {
  vi.unstubAllGlobals();
});

test("an unavailable verifier rejects even when its response contains success false", async () => {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json({ success: false }, { status: 503 })));

  await expect(validateTurnstileToken("test-token")).rejects.toThrow("HTTP 503");
});

test.each([true, false])("a successful verifier preserves challenge result %s", async (success) => {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json({ success })));

  await expect(validateTurnstileToken("test-token")).resolves.toBe(success);
});
