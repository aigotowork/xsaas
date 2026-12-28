export const INVOCATION_ID_HEADER = "x-request-id";
export const INVOCATION_PHASES = [
  "dispatch", "module", "context", "policy", "body", "identity", "provider", "decode", "procedure", "output", "error_projection", "response",
] as const;
export type InvocationPhase = typeof INVOCATION_PHASES[number];
