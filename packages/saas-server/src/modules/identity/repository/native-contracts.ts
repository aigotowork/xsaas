/** @aiPurpose Describe Better Auth's native persistence extension on one borrowed D1 session. */
import type { PromotionRegistrationInput, PromotionAccountSelector } from "@xsaas/saas-server/modules/promotion/referrals/model.ts";

/** Application binds admission configuration; these statements join Auth's batch, never another session. */
export interface AuthPromotionWrites {
  prepareRegistration(input: PromotionRegistrationInput): D1PreparedStatement[];
  prepareEmailVerified(input: PromotionAccountSelector): D1PreparedStatement[];
}

export interface NativePasskeyDeletion {
  active: boolean;
  userId?: string;
}
