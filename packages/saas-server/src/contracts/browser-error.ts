import { z } from "./validation";
import type { ActionErrorMessageKey } from "./action-error";
import { invocationDiagnosticSchema, type InvocationPhase } from "./invocation-diagnostic";

/** Browser transport failures use the same stable identity as generated Actions. */
export interface BrowserActionError {
  code: string;
  message: string;
  reason?: ActionErrorMessageKey;
  requestId?: string;
  phase?: InvocationPhase;
}

/** Match formatted Action errors against the same native input keys, including array indices. */
export type BrowserValidationErrors<Input> = { _errors?: string[] } & (
  NonNullable<Input> extends readonly (infer Item)[]
    ? { [index: number]: BrowserValidationErrors<Item> | undefined }
    : NonNullable<Input> extends object
      ? { [Key in keyof NonNullable<Input>]?: BrowserValidationErrors<NonNullable<Input>[Key]> }
      : Record<never, never>
);

const browserValidationIssueSchema = z.object({
  path: z.array(z.union([z.string(), z.number()])),
  message: z.string().max(16_384),
});

export type BrowserValidationIssue = z.output<typeof browserValidationIssueSchema>;

/** Wire structure only; the browser adapter proves selected catalog membership before exposing a typed reason. */
export const browserErrorDataSchema = z.object({
  reason: z.string().max(512).optional(),
  validationIssues: z.array(browserValidationIssueSchema).optional(),
}).extend(invocationDiagnosticSchema.shape);

export const browserProblemSchema = z.object({
  code: z.string().max(128),
  detail: z.string().max(16_384),
  message: z.string().max(16_384).optional(),
}).extend(browserErrorDataSchema.shape);
