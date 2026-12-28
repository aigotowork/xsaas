import "server-only";
import type { OpenAPIV3_1 } from "openapi-types";
import { z } from "@xsaas/saas-server/contracts/validation.ts";
import { buildApiInfo, buildApiSecuritySchemes, buildApiServers, buildApiTags } from "@xsaas/saas-server/runtime/http/openapi/definition.ts";
import { PROBLEM_BY_CODE, PROBLEM_JSON_CONTENT_TYPE, type ProblemCode } from "@xsaas/saas-server/runtime/operation/errors.ts";
import { problemSchema } from "@xsaas/saas-server/modules/api/schemas/common.schema.ts";
export function problemResponse(description: string): OpenAPIV3_1.ResponseObject {
  return {
    description,
    content: {
      [PROBLEM_JSON_CONTENT_TYPE]: { schema: z.toJSONSchema(problemSchema) as OpenAPIV3_1.SchemaObject },
    },
  };
}
// Declared on every authenticated operation so an agent reading the document knows the failure
// modes without calling anything. All five share the RFC 9457 problem shape.
//
// Keyed by the catalog code that represents each status, so the status numbers are the catalog's
// and cannot drift from it. The description below documents the whole response class; the catalog's
// `detail` is the sentence one runtime failure sends back — different readers, different texts.
const COMMON_ERROR_DESCRIPTIONS = {
  INPUT_PARSE_ERROR: "The request body, query, or path failed validation.",
  NOT_AUTHORIZED: "The credential is missing, malformed, expired, or revoked.",
  FORBIDDEN: "The credential lacks the required scope or the caller lacks the team permission.",
  NOT_FOUND: "The addressed resource does not exist or is not visible to this credential.",
  RATE_LIMITED: "Rate limit exceeded; retry after the number of seconds in `retry-after`. The `RateLimit-*` headers describe the exhausted bucket.",
} as const satisfies Partial<Record<ProblemCode, string>>;
export const COMMON_ERROR_RESPONSES: OpenAPIV3_1.ResponsesObject = Object.fromEntries(Object.entries(COMMON_ERROR_DESCRIPTIONS).map(([code, description]) => [
  PROBLEM_BY_CODE[code as ProblemCode].status,
  problemResponse(description),
]));
export function openApiGeneratorOptions() {
  return {
    documentation: {
      info: buildApiInfo(),
      servers: buildApiServers(),
      tags: buildApiTags(),
      components: { securitySchemes: buildApiSecuritySchemes() },
    },
  };
}
