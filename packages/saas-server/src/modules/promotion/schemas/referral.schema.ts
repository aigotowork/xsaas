/** @aiPurpose Bound optional explicit referral input shared by account creation actions. */
import { trimmedString } from "@xsaas/saas-server/contracts/validation.ts";
import { REFERRAL_CODE_MAX_LENGTH } from "@xsaas/saas-server/modules/promotion/referrals/rules.ts";

/** @aiPurpose Accept an optional explicit code. @aiUsage Registration revalidates the code against D1. */
export const referralCodeSchema = trimmedString({ min: 1, max: REFERRAL_CODE_MAX_LENGTH }).optional();
