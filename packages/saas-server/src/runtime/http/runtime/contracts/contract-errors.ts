import "server-only";

import { ORPCError, ValidationError, type AnyProcedure } from "@orpc/server";

import { ActionError } from "@xsaas/saas-server/contracts/action-error.ts";
import { actionErrorToProblem, type ProblemResult } from "@xsaas/saas-server/runtime/operation/errors.ts";
import { toFieldError } from "@xsaas/saas-server/runtime/operation/field-errors.ts";
import { normalizeContractError } from "@xsaas/saas-server/contracts/contract-error.ts";
import { z } from "@xsaas/saas-server/contracts/validation.ts";
import { markInvocationPhase } from "@xsaas/saas-cloudflare/observability/invocation.ts";

const INPUT_TARGETS = { params: "param", query: "query", body: "json", headers: "header" } as const;

/** Adapt native validation failures to the application's stable, value-free error vocabulary. */
export function mapContractError({ error, procedure, inputDecode = false }: { error: unknown; procedure: AnyProcedure; inputDecode?: boolean }): { error: Error; problem: ProblemResult } {
  const { route, inputSchema } = procedure["~orpc"];
  if (error instanceof ORPCError && error.code === "INTERNAL_SERVER_ERROR" && error.cause instanceof ValidationError) {
    markInvocationPhase("output");
  }
  const normalized = inputDecode && error instanceof SyntaxError
    ? new ActionError("INPUT_PARSE_ERROR", "The request body could not be decoded.")
    : normalizeContractError({ error, operationId: route.operationId });
  const problem = actionErrorToProblem({ error: normalized });
  if (error instanceof ORPCError && error.cause instanceof ValidationError) {
    if (error.code === "BAD_REQUEST" && inputSchema instanceof z.ZodType) {
      const parsed = inputSchema.safeParse(error.cause.data, { reportInput: true });
      if (!parsed.success) {
        problem.body.errors = parsed.error.issues.map((issue) => {
          if (route.inputStructure === "detailed") {
            const [part, ...path] = issue.path;
            return toFieldError({ issue: { ...issue, path }, target: INPUT_TARGETS[part as keyof typeof INPUT_TARGETS] ?? "json" });
          }
          const parameter = issue.path[0];
          const isPathParameter = typeof parameter === "string" && route.path?.includes(`{${parameter}}`);
          // Location follows oRPC's compact-input convention, solely for error presentation.
          const target = isPathParameter ? "param" : route.method === "GET" ? "query" : "json";
          return toFieldError({ issue, target });
        });
      }
    }
  }
  return { error: normalized, problem };
}
