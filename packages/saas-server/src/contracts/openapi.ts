import { OpenAPIGenerator } from "@orpc/openapi";
import { ZodToJsonSchemaConverter } from "@orpc/zod/zod4";
import type { AnySchema, ContractProcedure, Route } from "@orpc/contract";
import type { PublicOperationPolicy } from "./public-operation";
import type { AdminOperationPolicy } from "./admin-operation";
import type { OpenAPIV3_1 } from "openapi-types";
import { securityForAdminScope, securityForScope } from "./openapi-metadata";
import { adminOpenApiGeneratorOptions } from "@xsaas/saas-server/runtime/http/admin/openapi.ts";
import { COMMON_ERROR_RESPONSES, openApiGeneratorOptions, problemResponse } from "@xsaas/saas-server/runtime/http/openapi/options.ts";
import { audienceExtension } from "@xsaas/saas-server/runtime/operation/audience.ts";
import { PROBLEM_BY_CODE, type ProblemCode } from "@xsaas/saas-server/runtime/operation/errors.ts";
// Build-time entry: transport adapters never import the document generator or converter.
export async function generateApiDocuments({ publicContract, adminContract }: {
  publicContract: Record<string, ContractProcedure<AnySchema, AnySchema, Record<never, never>, PublicOperationPolicy>>;
  adminContract: Record<string, ContractProcedure<AnySchema, AnySchema, Record<never, never>, AdminOperationPolicy>>;
}) {
  const generator = new OpenAPIGenerator({ schemaConverters: [new ZodToJsonSchemaConverter()] });
  const [publicDocument, adminDocument]: [OpenAPIV3_1.Document, OpenAPIV3_1.Document] = await Promise.all([
    generator.generate(publicContract, openApiGeneratorOptions().documentation),
    generator.generate(adminContract, adminOpenApiGeneratorOptions().documentation),
  ]);
  for (const procedure of Object.values(publicContract)) {
    const { route, meta } = procedure["~orpc"];
    const operation = operationFor({ document: publicDocument, route });
    operation.security = meta.auth === "none" ? [] : securityForScope(meta.scope ?? undefined);
    if (meta.auth === "bearer") {
      Object.assign(operation, audienceExtension(meta.audience));
    }
    operation.responses = { ...errorResponses(meta.errorDescriptions), ...operation.responses };
  }
  for (const procedure of Object.values(adminContract)) {
    const { route, meta } = procedure["~orpc"];
    const operation = operationFor({ document: adminDocument, route });
    operation.security = securityForAdminScope(meta.scope);
    operation.responses = {
      ...errorResponses(meta.errorDescriptions),
      ...operation.responses,
    };
  }
  return { public: publicDocument, admin: adminDocument };
}

function errorResponses(descriptions?: Partial<Record<ProblemCode, string>>): OpenAPIV3_1.ResponsesObject {
  return {
    ...COMMON_ERROR_RESPONSES,
    ...Object.fromEntries(Object.entries(descriptions ?? {}).map(([code, description]) => [
      PROBLEM_BY_CODE[code as ProblemCode].status, problemResponse(description),
    ])),
  };
}

function operationFor({ document, route }: { document: OpenAPIV3_1.Document; route: Route }): OpenAPIV3_1.OperationObject {
  const operation = document.paths?.[route.path ?? ""]?.[(route.method ?? "GET").toLowerCase() as OpenAPIV3_1.HttpMethods];
  if (!operation) {
    throw new Error(`${route.operationId}: the contract operation is missing from its generated document.`);
  }
  return operation;
}
