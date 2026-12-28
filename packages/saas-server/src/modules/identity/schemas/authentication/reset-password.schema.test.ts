import { expect, test } from "vitest";

import { validationKey } from "@xsaas/saas-server/contracts/validation.ts";
import { PASSWORD_MIN_LENGTH, PASSWORD_MAX_LENGTH } from "./password.schema.ts";
import { resetPasswordInputSchema, resetPasswordSchema } from "./reset-password.schema.ts";

const password = "a".repeat(PASSWORD_MIN_LENGTH);

test("password confirmation is attached to its field even if the token is absent", () => {
  const parsed = resetPasswordSchema.safeParse({ password, confirmPassword: `${password}b` });
  expect(parsed.error?.issues).toContainEqual(expect.objectContaining({
    path: ["confirmPassword"], message: validationKey("passwordsDoNotMatch"),
  }));
});

test("valid matching passwords keep the original input and strip unknown object keys", () => {
  expect(resetPasswordSchema.parse({ token: "token", password, confirmPassword: password, extra: true }))
    .toEqual({ token: "token", password, confirmPassword: password });
});

test("the shared use case accepts token and password without form confirmation", () => {
  expect(resetPasswordInputSchema.parse({ token: "token", password, confirmPassword: "form-only" }))
    .toEqual({ token: "token", password });
});

test.each([PASSWORD_MIN_LENGTH - 1, PASSWORD_MAX_LENGTH + 1])(
  "the form and shared use case enforce the same password policy at length %i",
  (length) => {
    const input = { token: "token", password: "a".repeat(length) };

    expect(resetPasswordInputSchema.safeParse(input).success).toBe(false);
    expect(resetPasswordSchema.safeParse({ ...input, confirmPassword: input.password }).success).toBe(false);
  },
);
