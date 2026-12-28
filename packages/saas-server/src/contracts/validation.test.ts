import { zodResolver } from "@hookform/resolvers/zod";

import { describe, expect, test } from "vitest";

import { coerceDate, coerceNumber, encodeValidationMessage, emailString, minMaxString, normalizeEmail, timestampString, trimmedString, validationKey, z } from "@xsaas/saas-server/contracts/validation.ts";

const LABEL_MIN_LENGTH = 1;
const LABEL_MAX_LENGTH = 8;
const GENEROUS_MAX_LENGTH = 64;

const labelSchema = trimmedString({ min: LABEL_MIN_LENGTH, max: LABEL_MAX_LENGTH });
const generousLabelSchema = trimmedString({
  min: LABEL_MIN_LENGTH,
  max: GENEROUS_MAX_LENGTH,
});

// Values made only of invisible non-whitespace characters: `z.string().trim()` leaves them intact, so they
// used to satisfy `minLength` and persist as a visually blank label.
const invisibleOnlyValues: Record<string, string> = {
  "zero-width spaces": "​​",
  "hangul filler": "ㅤ",
  "soft hyphen": "­",
  "word joiner": "⁠",
  "right-to-left override": "‮",
};

// Invisible characters that carry meaning next to visible ones: ZWJ binds emoji sequences, ZWNJ is
// orthographically required in Persian and Hindi, and bidi marks set the direction of real text.
const visibleValues: Record<string, string> = {
  ascii: "Acme",
  "emoji zero-width joiner sequence": "\u{1F469}‍\u{1F4BB} Team",
  "multi-person emoji sequence": "\u{1F468}‍\u{1F469}‍\u{1F467}",
  "persian zero-width non-joiner": "می‌خواهم",
  "hindi zero-width non-joiner": "क्‌ष",
  "bidi mark beside letters": "‏شركة",
  "embedded zero-width space": "Acme​Corp",
};

describe("trimmedString", () => {
  for (const [name, value] of Object.entries(invisibleOnlyValues)) {
    test(`rejects a value made only of ${name}`, () => {
      expect(labelSchema.safeParse(value).success).toBe(false);
    });
  }

  for (const [name, value] of Object.entries(visibleValues)) {
    test(`accepts ${name}`, () => {
      expect(generousLabelSchema.safeParse(value).success).toBe(true);
    });
  }

  test("still trims surrounding whitespace", () => {
    const result = labelSchema.safeParse("  Acme  ");

    expect(result.success && result.data).toBe("Acme");
  });

  test("rejects a whitespace-only value", () => {
    expect(labelSchema.safeParse("   ").success).toBe(false);
  });

  test("reports the caller's min message for an invisible-only value", () => {
    const minMessage = "min-message";
    const schema = trimmedString({ min: LABEL_MIN_LENGTH, max: LABEL_MAX_LENGTH, minMessage });
    const result = schema.safeParse("​");

    expect(result.success).toBe(false);
    expect(result.error?.issues?.[0]?.message).toBe(minMessage);
  });

  test("an oversized invisible payload trips the length check first", () => {
    const maxMessage = "max-message";
    const schema = trimmedString({ min: LABEL_MIN_LENGTH, max: LABEL_MAX_LENGTH, maxMessage });
    const result = schema.safeParse("​".repeat(LABEL_MAX_LENGTH + 1));

    expect(result.success).toBe(false);
    expect(result.error?.issues?.[0]?.message).toBe(maxMessage);
  });
});


describe("shared validation contract", () => {
  test("distinguishes required and invalid types with the existing message keys", () => {
    const schema = minMaxString({ min: 1, max: 10, minMessage: "custom-required" });
    expect(schema.safeParse(undefined).error?.issues[0]?.message).toBe("custom-required");
    expect(schema.safeParse(12).error?.issues[0]?.message).toBe(validationKey("invalidString"));
    expect(z.object({ name: z.string() }).safeParse({}).error?.issues[0]?.message).toBe(validationKey("required"));
    expect(z.number().safeParse("12").error?.issues[0]?.message).toBe(validationKey("invalidNumber"));
  });

  test("a single min/max helper retains its default required message", () => {
    expect(minMaxString({ min: 2, minMessage: "custom-min" }).safeParse(undefined).error?.issues[0]?.message)
      .toBe(validationKey("required"));
    expect(minMaxString({ min: 2, minMessage: "custom-min" }).safeParse("a").error?.issues[0]?.message)
      .toBe("custom-min");
  });

  test("email validation preserves existing spellings and leaves normalization explicit", () => {
    const email = "Some_User+tag@Example.COM";
    expect(emailString().parse(email)).toBe(email);
    expect(normalizeEmail(`  ${email}  `)).toBe("some_user+tag@example.com");
    expect(emailString().safeParse("user..name@example.com").success).toBe(false);
    expect(emailString().safeParse(4).error?.issues[0]?.message).toBe(validationKey("invalidString"));
  });

  test("coercion accepts the same number/date inputs and uses keyed failures", () => {
    expect(coerceNumber().parse("12")).toBe(12);
    expect(coerceNumber().parse("")).toBe(0);
    expect(coerceNumber().safeParse("bad").error?.issues[0]?.message).toBe(validationKey("invalidNumber"));
    expect(coerceDate().parse("2026-11-01")).toEqual(new Date("2026-11-01"));
    expect(coerceDate().safeParse("bad").error?.issues[0]?.message).toBe(validationKey("invalidDate"));
  });

  test("timestamp checks preserve accepted offsets and generated date-time metadata", () => {
    const schema = z.string().max(40).check(timestampString());
    for (const input of ["2026-11-01T00:00:00Z", "2026-11-01 00:00:00+0800", "2026-11-01T00:00:00+08"]) {
      expect(schema.safeParse(input).success).toBe(true);
    }
    expect(schema.safeParse("2026-11-01").success).toBe(false);
    expect(z.toJSONSchema(schema)).toMatchObject({ type: "string", format: "date-time", maxLength: 40 });
  });
});


test("the form resolver uses native Zod output, defaults and stable field messages", async () => {
  const schema = z.object({ name: trimmedString({ min: 1, max: 8 }), count: z.number().prefault(2) });
  const resolve = zodResolver(schema);
  const options = { fields: {}, shouldUseNativeValidation: false };
  expect(await resolve({ name: "  Acme  " }, undefined, options)).toEqual({ values: { name: "Acme", count: 2 }, errors: {} });
  const result = await resolve({ name: "   " }, undefined, options);
  expect(result.errors.name?.message).toBe(encodeValidationMessage("minLength", { min: 1 }));
});
