import "server-only";

import { ORPCError, ValidationError } from "@orpc/server";

import { ActionError } from "@xsaas/saas-server/contracts/action-error.ts";
import { z } from "@xsaas/saas-server/contracts/validation.ts";

export function normalizeContractError({ error, operationId }: {
  error: unknown;
  operationId: string | undefined;
}): Error {
  if (error instanceof ORPCError && error.cause instanceof ValidationError && error.code === "INTERNAL_SERVER_ERROR") {
    // Native output validation retains the result, which may contain a newly issued secret.
    return new Error(`${operationId ?? "unknown"}: response failed contract validation.`);
  }
  if (error instanceof ORPCError && error.code === "BAD_REQUEST" && error.cause instanceof Error
    && !(error.cause instanceof ValidationError) && !(error.cause instanceof SyntaxError)) {
    // Native decoding may wrap a resource/I/O fault as BAD_REQUEST; that is not evidence of invalid input.
    return error.cause;
  }
  if (error instanceof z.ZodError || (error instanceof ORPCError && error.code === "BAD_REQUEST")) {
    return new ActionError("INPUT_PARSE_ERROR", { key: "Client.Errors.invalidInput" });
  }
  return error instanceof Error ? error : new Error(String(error));
}
