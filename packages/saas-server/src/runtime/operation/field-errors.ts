/** @aiPurpose Map native validation issues to stable machine field errors without exposing input or localized copy. */
import type { z } from "@xsaas/saas-server/contracts/validation.ts";

/**
 * The whole published vocabulary. A code here is public contract — renaming one breaks every
 * client branching on it, the same discipline `operationId`s and scope names are held to.
 */
export const FIELD_ERROR_CODES = [
  "required",
  "invalid_type",
  "invalid_value",
  "invalid_format",
  "min_length",
  "max_length",
  "min_value",
  "max_value",
] as const;

type FieldErrorCode = (typeof FIELD_ERROR_CODES)[number];

/**
 * OpenAPI's own parameter-location vocabulary, so a client can line an error up with the
 * parameters the operation documents.
 */
export const FIELD_ERROR_LOCATIONS = ["body", "query", "path", "header", "cookie"] as const;

type FieldErrorLocation = (typeof FIELD_ERROR_LOCATIONS)[number];

/** Hono's validator targets onto that vocabulary. */
const LOCATION_BY_TARGET: Record<string, FieldErrorLocation> = {
  json: "body",
  form: "body",
  query: "query",
  param: "path",
  header: "header",
  cookie: "cookie",
};

// Parse with reportInput: true at machine boundaries: Zod otherwise omits the received
// value, which is needed to distinguish an absent field from a wrong-typed value.
type ValidationIssue = z.core.$ZodIssue;

export interface ProblemFieldError {
  in: FieldErrorLocation;
  /** RFC 6901 JSON Pointer; an empty pointer addresses the whole payload. */
  pointer: string;
  code: FieldErrorCode;
  params?: Record<string, string | number>;
}

const FORMAT_NAMES: Record<string, string> = {
  datetime: "iso_timestamp",
  date: "iso_date",
};

function toCodeAndParams(issue: ValidationIssue): Pick<ProblemFieldError, "code" | "params"> {
  if ("input" in issue && issue.input === undefined) {
    return { code: "required" };
  }
  if (issue.code === "invalid_type") {
    return {
      code: "invalid_type",
      params: { expected: issue.expected === "int" ? "integer" : issue.expected },
    };
  }
  if (issue.code === "invalid_format") {
    return { code: "invalid_format", params: { format: FORMAT_NAMES[issue.format] ?? issue.format } };
  }
  if (issue.code === "too_small" || issue.code === "too_big") {
    return toBoundCodeAndParams(issue);
  }
  return { code: "invalid_value" };
}

function toBoundCodeAndParams(issue: Extract<ValidationIssue, { code: "too_small" | "too_big" }>): Pick<ProblemFieldError, "code" | "params"> {
  const isMinimum = issue.code === "too_small";
  const limit = isMinimum ? issue.minimum : issue.maximum;
  if (typeof limit !== "number") {
    return { code: "invalid_value" };
  }
  const params = { [isMinimum ? "min" : "max"]: limit };
  if (issue.origin === "string" || issue.origin === "array") {
    return { code: isMinimum ? "min_length" : "max_length", params };
  }
  if (issue.origin === "number" || issue.origin === "int") {
    return { code: isMinimum ? "min_value" : "max_value", params };
  }
  return { code: "invalid_value" };
}

export function toFieldError({ issue, target }: { issue: ValidationIssue; target: string }): ProblemFieldError {
  const { code, params } = toCodeAndParams(issue);
  return {
    in: LOCATION_BY_TARGET[target] ?? "body",
    pointer: issue.path.map((segment) => `/${String(segment).replace(/~/g, "~0").replace(/\//g, "~1")}`).join(""),
    code,
    ...(params ? { params } : {}),
  };
}
