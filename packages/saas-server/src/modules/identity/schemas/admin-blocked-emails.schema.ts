import { BLOCKED_EMAIL_PATTERN_MAX_LENGTH, BLOCKED_EMAIL_REASON_MAX_LENGTH } from "@xsaas/app/config/constants.ts";
import { encodeValidationMessage, maxString, minMaxString, z, validationKey } from "@xsaas/saas-server/contracts/validation.ts";
import { adminTablePaginationFields } from "@xsaas/saas-server/contracts/schemas/fields.ts";
import { isValidEmailPattern } from "@xsaas/saas-server/modules/identity/auth/registration-pattern.ts";

// The single declaration of what a blocklist entry is. The add dialog, the server action, and the
// internal route all spread these fields, so the accepted pattern format exists once in the
// codebase and the form can never accept a shape the matcher would not recognise.
export const createBlockedEmailFields = {
  // One flat pipe rather than `minMaxString(...)` wrapped in a check: `bounded-strings.test.ts`
  // reads the bound off this node's own actions, and a nested pipe hides it from that walk.
  // `isValidEmailPattern` is the same parser the service stores from and the matcher reads with,
  // and it runs last so an oversized value trips the length rule first.
  pattern: z.string().trim().min(1, validationKey("required")).max(BLOCKED_EMAIL_PATTERN_MAX_LENGTH, encodeValidationMessage("maxLength", { max: BLOCKED_EMAIL_PATTERN_MAX_LENGTH })).refine(isValidEmailPattern, validationKey("invalidEmailPattern")),
  reason: (maxString(BLOCKED_EMAIL_REASON_MAX_LENGTH)).optional(),
};

export const createBlockedEmailSchema = z.object(createBlockedEmailFields);

export const getBlockedEmailsSchema = z.object({
  ...adminTablePaginationFields,
});

/** The add dialog's preview: how many existing accounts a pattern would have matched. */
export const countMatchingUsersSchema = z.object({
  pattern: minMaxString({ min: 1, max: BLOCKED_EMAIL_PATTERN_MAX_LENGTH }),
});

export type CreateBlockedEmailSchema = z.output<typeof createBlockedEmailSchema>;
