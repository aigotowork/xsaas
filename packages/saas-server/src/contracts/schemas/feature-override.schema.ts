/** @aiPurpose Bound the three declared operational feature changes on client and server. */
import { FEATURE_KEYS, FEATURE_OVERRIDE_REASON_MAX_LENGTH } from "@xsaas/app/config/features/contracts.ts";
import { trimmedString, z } from "@xsaas/saas-server/contracts/validation.ts";

export const featureOverrideSchema = z.object({
  key: z.enum(FEATURE_KEYS),
  value: z.boolean().nullable(),
  expectedRevision: z.number().int().min(0),
  reason: trimmedString({ min: 1, max: FEATURE_OVERRIDE_REASON_MAX_LENGTH }),
});

export type FeatureOverrideInput = z.output<typeof featureOverrideSchema>;
