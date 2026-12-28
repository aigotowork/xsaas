import { describe, expect, test } from "vitest";

import { newPasswordSchema, PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH } from "./password.schema.ts";

describe("newPasswordSchema", () => {
  test("requires the current minimum length", () => {
    expect(newPasswordSchema.safeParse("a".repeat(PASSWORD_MIN_LENGTH - 1)).success).toBe(false);
    expect(newPasswordSchema.safeParse("a".repeat(PASSWORD_MIN_LENGTH)).success).toBe(true);
  });

  test("enforces the maximum length", () => {
    expect(newPasswordSchema.safeParse("a".repeat(PASSWORD_MAX_LENGTH)).success).toBe(true);
    expect(newPasswordSchema.safeParse("a".repeat(PASSWORD_MAX_LENGTH + 1)).success).toBe(false);
  });

  test("allows arbitrary characters without composition rules", () => {
    expect(newPasswordSchema.safeParse("correct horse 🐴 battery staple").success).toBe(true);
  });
});

test("sign-in applies the same password policy as account creation", async () => {
  const { signInSchema } = await import("./signin.schema.ts");
  for (const length of [PASSWORD_MIN_LENGTH - 1, PASSWORD_MIN_LENGTH, PASSWORD_MAX_LENGTH, PASSWORD_MAX_LENGTH + 1]) {
    const password = "a".repeat(length);
    expect(signInSchema.safeParse({ email: "user@example.com", password }).success).toBe(newPasswordSchema.safeParse(password).success);
  }
});
