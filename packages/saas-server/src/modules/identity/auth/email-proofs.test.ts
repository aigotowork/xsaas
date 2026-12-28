/** @aiPurpose Retain native proof identity, expiry and non-redemption semantics through injected readers. */
import { signJWT, verifyJWT } from "better-auth/crypto";
import { beforeEach, expect, test, vi } from "vitest";
import { DEFAULT_LOCALE } from "@xsaas/app/config/i18n/config.ts";
import { createAuthEmailProofs } from "./email-proofs";
import type { AuthEmailProofs } from "./contracts";

vi.mock("server-only", () => ({}));
const NOW = Date.now();
const EXPIRY = new Date(NOW + 60_000);
const EMAIL = "recipient@example.test";
const SECRET = "test-native-secret";
const findVerificationValue = vi.fn();
const findForReset = vi.fn();
const findForVerification = vi.fn();
const proofs = createAuthEmailProofs({
  authority: Promise.resolve({ secret: SECRET, internalAdapter: { findVerificationValue } }),
  users: { findForReset, findForVerification }, now: () => NOW,
});
const reset: Parameters<AuthEmailProofs["legacyContentExpiry"]>[0]["payload"] = {
  to: EMAIL, template: "password-reset", locale: DEFAULT_LOCALE, data: { resetToken: "native-proof", username: "Recipient" },
};
beforeEach(() => {
  vi.clearAllMocks();
  findVerificationValue.mockResolvedValue({ value: "user", expiresAt: EXPIRY });
  findForReset.mockResolvedValue({ email: EMAIL, bannedAt: null });
  findForVerification.mockResolvedValue({ emailVerified: false, bannedAt: null });
});
test("reads exact native reset expiry without redeeming proof or creating a session", async () => {
  await expect(proofs.legacyContentExpiry({ payload: reset })).resolves.toBe(EXPIRY.toISOString());
  expect(findVerificationValue).toHaveBeenCalledExactlyOnceWith("reset-password:native-proof");
  expect(findForReset).toHaveBeenCalledExactlyOnceWith({ userId: "user" });
  expect(findForVerification).not.toHaveBeenCalled();
});
test.each([null, { value: "user", expiresAt: new Date(NOW) }])("missing/expired reset proof has no live content: %o", async (proof) => {
  findVerificationValue.mockResolvedValue(proof);
  await expect(proofs.legacyContentExpiry({ payload: reset })).resolves.toBeNull();
  expect(findForReset).not.toHaveBeenCalled();
});
test.each([undefined, { email: "other@example.test", bannedAt: null }, { email: EMAIL, bannedAt: new Date() }])("reset proof requires matching live identity: %o", async (user) => {
  findForReset.mockResolvedValue(user);
  await expect(proofs.legacyContentExpiry({ payload: reset })).resolves.toBeNull();
});
async function verification(token: string) {
  return proofs.legacyContentExpiry({ payload: { to: EMAIL, template: "email-verification", locale: DEFAULT_LOCALE, data: { verificationToken: token, username: "Recipient" } } });
}
test("validates native verification signature and returns original signed expiry", async () => {
  const token = await signJWT({ email: EMAIL }, SECRET, 60);
  const expiry = await verification(token);
  const signed = await verifyJWT<{ exp: number }>(token, SECRET);
  expect(expiry).toBe(new Date(signed!.exp * 1000).toISOString());
  expect(findVerificationValue).not.toHaveBeenCalled();
  expect(findForVerification).toHaveBeenCalledExactlyOnceWith({ email: EMAIL });
});
test.each(["not-a-jwt", "altered.token.proof"])("invalid native JWT does not read an account: %s", async (token) => {
  await expect(verification(token)).resolves.toBeNull();
  expect(findForVerification).not.toHaveBeenCalled();
});
test("wrong recipient, wrong signature and expired verification proof are absent", async () => {
  for (const token of [await signJWT({ email: "other@example.test" }, SECRET, 60), await signJWT({ email: EMAIL }, "different-secret", 60), await signJWT({ email: EMAIL }, SECRET, -1)]) {
    await expect(verification(token)).resolves.toBeNull();
  }
  expect(findForVerification).not.toHaveBeenCalled();
});
test.each([undefined, { emailVerified: true, bannedAt: null }, { emailVerified: false, bannedAt: new Date() }])("verified/banned/missing account receives no verification content: %o", async (user) => {
  findForVerification.mockResolvedValue(user);
  await expect(verification(await signJWT({ email: EMAIL }, SECRET, 60))).resolves.toBeNull();
});
test("storage read failure remains unknown, never absence", async () => {
  findForReset.mockRejectedValue(new Error("D1 unavailable"));
  await expect(proofs.legacyContentExpiry({ payload: reset })).rejects.toThrow("D1 unavailable");
});
test("native proof lookup failure propagates without reading the recipient", async () => {
  findVerificationValue.mockRejectedValueOnce(new Error("native proof storage unavailable"));
  await expect(proofs.legacyContentExpiry({ payload: reset })).rejects.toThrow("native proof storage unavailable");
  expect(findForReset).not.toHaveBeenCalled();
});
