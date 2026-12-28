/** @aiPurpose Preserve safe feedback failures and bounded input validation without acquiring infrastructure. */
import "server-only";
import { ActionError } from "@xsaas/saas-server/contracts/action-error.ts";
import { z } from "@xsaas/saas-server/contracts/validation.ts";

export function feedbackUnavailable(): ActionError {
  return new ActionError("SERVICE_UNAVAILABLE", { key: "Client.Feedback.errorUnavailable" });
}

export function parseFeedbackInput<TSchema extends z.ZodType>({ schema, input }: { schema: TSchema; input: unknown }): z.output<TSchema> {
  const parsed = schema.safeParse(input);
  if (!parsed.success) {
    throw new ActionError("INPUT_PARSE_ERROR", { key: "Client.Errors.invalidInput" });
  }
  return parsed.data;
}
