import { z } from "zod";

import { EMAIL_MAX_LENGTH } from "./policy.ts";
import { encodeValidationMessage, validationKey } from "./validation-messages.ts";

// Retain the accepted identity and timestamp spellings at existing application boundaries.
export const EMAIL_PATTERN = /^[\w+-]+(?:\.[\w+-]+)*@[\da-zA-Z]+(?:[.-][\da-zA-Z]+)*\.[a-zA-Z]{2,}$/u;
const ISO_TIMESTAMP_PATTERN = /^\d{4}-(?:0[1-9]|1[0-2])-(?:[12]\d|0[1-9]|3[01])[T ](?:0\d|1\d|2[0-3])(?::[0-5]\d){2}(?:\.\d{1,9})?(?:Z| ?[+-](?:0\d|1\d|2[0-3])(?::?[0-5]\d)?)$/u;
// ZWJ and ZWNJ carry meaning inside visible names; do not remove them.
const VISIBLE_CHARACTER = /[^\p{White_Space}\p{Cc}\p{Cf}\p{Default_Ignorable_Code_Point}]/u;
const REQUIRED_FIELD_MESSAGE = validationKey("required");
const INVALID_STRING_MESSAGE = validationKey("invalidString");
const INVALID_NUMBER_MESSAGE = validationKey("invalidNumber");
const INVALID_EMAIL_MESSAGE = validationKey("invalidEmail");
const TYPE_MESSAGES: Record<string, string> = {
  string: INVALID_STRING_MESSAGE,
  number: INVALID_NUMBER_MESSAGE,
  int: INVALID_NUMBER_MESSAGE,
  boolean: validationKey("invalidBoolean"),
  date: validationKey("invalidDate"),
  object: validationKey("invalidObject"),
};

export { z, encodeValidationMessage, validationKey };

z.config({
  customError: (issue) => {
    if (issue.code === "invalid_type") {
      return issue.input === undefined
        ? REQUIRED_FIELD_MESSAGE
        : TYPE_MESSAGES[issue.expected];
    }
    return undefined;
  },
});

function stringType(requiredMessage: string) {
  return z.string({
    error: (issue) => issue.input === undefined ? requiredMessage : INVALID_STRING_MESSAGE,
  });
}

export function requiredString(message?: string) {
  const requiredMessage = message ?? REQUIRED_FIELD_MESSAGE;
  return stringType(requiredMessage).min(1, { error: requiredMessage, abort: true });
}

// Abort on the length bound before evaluating the email pattern.
export function emailString(message?: string) {
  return requiredString()
    .max(EMAIL_MAX_LENGTH, {
      error: encodeValidationMessage("emailMaxLength", { max: EMAIL_MAX_LENGTH }),
      abort: true,
    })
    .email({ pattern: EMAIL_PATTERN, error: message ?? INVALID_EMAIL_MESSAGE });
}

// Canonical form for identity lookups and storage; emailString deliberately only validates.
export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function minString(length: number, message?: string) {
  return stringType(REQUIRED_FIELD_MESSAGE)
    .min(length, message ?? encodeValidationMessage("minLength", { min: length }));
}

export function maxString(length: number, message?: string) {
  return stringType(REQUIRED_FIELD_MESSAGE)
    .max(length, message ?? encodeValidationMessage("maxLength", { max: length }));
}

export function minMaxString({ min, max, minMessage, maxMessage }: {
  min?: number;
  max?: number;
  minMessage?: string;
  maxMessage?: string;
}) {
  const requiredMessage = typeof min === "number" && typeof max === "number"
    ? minMessage ?? REQUIRED_FIELD_MESSAGE
    : REQUIRED_FIELD_MESSAGE;
  let schema = stringType(requiredMessage);
  if (typeof min === "number") {
    schema = schema.min(min, minMessage ?? encodeValidationMessage("minLength", { min }));
  }
  if (typeof max === "number") {
    schema = schema.max(max, maxMessage ?? encodeValidationMessage("maxLength", { max }));
  }
  return schema;
}

export function trimmedString({ min, max, minMessage, maxMessage }: {
  min: number;
  max: number;
  minMessage?: string;
  maxMessage?: string;
}) {
  return stringType(minMessage ?? REQUIRED_FIELD_MESSAGE)
    .trim()
    .min(min, minMessage ?? encodeValidationMessage("minLength", { min }))
    .max(max, {
      error: maxMessage ?? encodeValidationMessage("maxLength", { max }),
      abort: true,
    })
    .refine((value) => VISIBLE_CHARACTER.test(value), minMessage ?? REQUIRED_FIELD_MESSAGE);
}

export function coerceNumber() {
  return z.coerce.number({ error: INVALID_NUMBER_MESSAGE });
}

export function coerceDate() {
  return z.coerce.date({ error: validationKey("invalidDate") });
}

// A native format check also preserves date-time metadata in generated JSON Schema.
export function timestampString(params?: { error?: string; abort?: boolean }) {
  return z.stringFormat("datetime", ISO_TIMESTAMP_PATTERN, params);
}
