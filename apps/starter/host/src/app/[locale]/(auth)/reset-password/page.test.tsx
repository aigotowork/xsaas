/** @aiPurpose Ensure native opaque reset proofs are checked by submission rather than legacy KV reads during page load. */
import { expect, test, vi } from "vitest";
import { TOKEN_MAX_LENGTH } from "@xsaas/app/config/constants.ts";

vi.mock("server-only", () => ({}));
vi.mock("next/navigation", () => ({ notFound: () => { throw new Error("not-found"); } }));
vi.mock("@xsaas/i18n/translator.ts", () => ({ getMessages: vi.fn() }));
vi.mock("@xsaas/saas-client/features/auth/reset-password/reset-password.client.tsx", () => ({ default: () => null }));
const { default: ResetPasswordPage } = await import("./page");

test("renders a reset form for an opaque token without prevalidating its authority", async () => {
  const page = await ResetPasswordPage({ searchParams: Promise.resolve({ token: "opaque-native-proof" }) });
  expect(page).toMatchObject({ props: {} });
});

test.each([undefined, "", "t".repeat(TOKEN_MAX_LENGTH + 1)])("refuses missing or oversized reset query input", async (token) => {
  await expect(ResetPasswordPage({ searchParams: Promise.resolve({ token }) })).rejects.toThrow("not-found");
});
