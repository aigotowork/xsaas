import { z } from "./validation";

import { INVOCATION_PHASES } from "../runtime/policy/invocation";
export { INVOCATION_ID_HEADER } from "../runtime/policy/invocation";
export type { InvocationPhase } from "../runtime/policy/invocation";
const invocationPhaseSchema = z.enum(INVOCATION_PHASES);

/** Only server-issued opaque correlation and finite responsibility names cross the transport. */
export const invocationDiagnosticSchema = z.object({
  requestId: z.string().max(128).regex(/^[\w-]+$/).optional(),
  phase: invocationPhaseSchema.optional(),
});
