/** @aiPurpose Bound private local settings mutations and single-key reveal requests. */
import { z } from "../validation.ts";

export const SETTING_VALUE_LIMIT = 8192;
const SETTING_NAME_LIMIT = 160;
const SETTING_UPDATE_LIMIT = 100;

const settingName = z.string().min(1).max(SETTING_NAME_LIMIT).regex(/^[A-Za-z_][A-Za-z0-9_]*$/);

export const setupSettingsUpdateSchema = z.strictObject({
  updates: z.array(z.discriminatedUnion("operation", [
    z.strictObject({ name: settingName, operation: z.literal("replace"), value: z.string().max(SETTING_VALUE_LIMIT).refine((value) => !value.includes("\0")) }),
    z.strictObject({ name: settingName, operation: z.literal("clear") }),
  ])).min(1).max(SETTING_UPDATE_LIMIT),
});

export const setupSettingsRevealSchema = z.strictObject({ name: settingName });

export type SetupSettingsUpdateInput = z.infer<typeof setupSettingsUpdateSchema>;
