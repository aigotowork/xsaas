/** @aiPurpose Expose registration policy and its explicit storage adapter. */
export type { RegistrationPolicy } from "./contracts";

export { createRegistrationPolicy } from "./blocked-email-guard";

export { createAuthAnalytics } from "./analytics";
export type { AuthAnalytics, NativeAuthAnalyticsContext } from "./contracts";
export type { AuthAnalyticsDependencies } from "./ports";

export { createAuthEmailProofs } from "./email-proofs";

export type { AuthEmailProofs } from "./contracts";


export type { AuthEmailProofDependencies } from "./ports";

export { createCurrentSessionReader } from "./session-reader";
export type { CurrentSessionDependencies } from "./ports";
