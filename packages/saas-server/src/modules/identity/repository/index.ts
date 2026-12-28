/** @aiPurpose Expose shared native storage, session persistence and live account authority. */
export { createIdentityAuthorityRepo } from "./authority";
export { createAuthDatabase } from "./native-auth";
export { createAuthStorageAdapter } from "./native-storage";
export { createSessionIdentityRepo, createSessionLifecycleRepo, createAuthRuntimeRepo, createUserActivityRepo } from "./sessions";
export { createAuthMaintenanceRepo } from "./maintenance";
export type { AuthAnalyticsRepo, AuthProofUserRepo, IdentityAuthorityRepo, SessionIdentityRepo, SessionLifecycleRepo, AuthMaintenanceRepo } from "./contracts";
export type { AuthPromotionWrites } from "./native-contracts";
