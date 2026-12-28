import { timestampString, z } from "@xsaas/saas-server/contracts/validation.ts";
import { FIELD_ERROR_CODES, FIELD_ERROR_LOCATIONS } from "@xsaas/saas-server/runtime/operation/field-errors.ts";

// Response shapes for the public REST API. They document the contract in the OpenAPI document,
// and every handler types its mapper as `z.output<typeof schema>`. oRPC also validates the
// response at the transport boundary to catch payloads that drift from their declared shape.

export const problemSchema = z.object({
  type: z.string(),
  title: z.string(),
  status: z.number(),
  // Stable, untranslated machine code (NOT_AUTHORIZED, FORBIDDEN, RATE_LIMITED, ...).
  code: z.string(),
  detail: z.string(),
  requestId: z.string().optional(),
  retryAfter: z.number().optional(),
  // Present on validation 400s: one entry per rejected value. Both vocabularies are published as
  // enums from their own catalogs, so an agent reads them off the document instead of guessing.
  errors: (z.array(z.object({
        // Which part of the request the value came from, in OpenAPI's parameter vocabulary.
        in: z.enum(FIELD_ERROR_LOCATIONS),
        // RFC 6901 JSON Pointer to the rejected value; "" addresses the whole payload.
        pointer: z.string(),
        code: z.enum(FIELD_ERROR_CODES),
        // The violated constraint, when the code carries one: {"min":2}.
        params: (z.record(z.string(), z.union([z.string(), z.number()]))).optional(),
      }))).optional(),
});

export const successSchema = z.object({
  success: z.literal(true),
});

export { teamIdParamSchema } from "@xsaas/saas-server/contracts/schemas/fields.ts";

// Every timestamp the API emits is an ISO 8601 string; `null` means "never" / "not yet".
export const isoDateSchema = z.string().check(timestampString());
export const nullableIsoDateSchema = isoDateSchema.nullable();

// Hono supplies query strings while MCP supplies native scalars; accept both without
// coercing arbitrary objects or booleans into numeric values.
function toQueryNumber(value: unknown): number {
  return typeof value === "string" || typeof value === "number" ? Number(value) : Number.NaN;
}

export function integerQueryField({ min, max, fallback }: { min: number; max?: number; fallback: number }) {
  const number = z.number().int().min(min);
  const bounded = max === undefined ? number : number.max(max);
  return z.preprocess(toQueryNumber, bounded).prefault(fallback);
}

export function booleanQueryField() {
  return z.preprocess((value) => typeof value === "string" ? value === "true" : Boolean(value), z.boolean());
}
