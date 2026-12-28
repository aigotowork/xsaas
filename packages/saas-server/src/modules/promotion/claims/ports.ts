/** @aiPurpose Admission storage preserves one primary session and one indivisible claim/reward commit. */
import type { PromotionClaimsRepo } from "@xsaas/saas-server/modules/promotion/repository/index.ts";

export type { AdmissionContext, AdmissionInput, AdmissionPlan, ClaimEnrollment } from "./model";
export interface PromotionClaimsDependencies { repo: PromotionClaimsRepo; admissionsEnabled: () => boolean | Promise<boolean>; now: () => number; newId: () => string }
