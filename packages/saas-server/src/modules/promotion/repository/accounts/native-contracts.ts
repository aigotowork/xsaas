import type { PromotionAccountSelector, PromotionRegistrationInput } from "@xsaas/saas-server/modules/promotion/referrals/contracts.ts";

/** Native cross-domain storage seam: append these statements after Auth writes in its existing D1 batch. */
export interface PromotionAccountRepo {
  prepareRegistration(input: PromotionRegistrationInput & { admissionsEnabled: boolean }): D1PreparedStatement[];
  prepareEmailVerified(input: PromotionAccountSelector & { admissionsEnabled: boolean }): D1PreparedStatement[];
  recordEmailVerified(input: { userId: string; admissionsEnabled: boolean }): Promise<void>;
}
