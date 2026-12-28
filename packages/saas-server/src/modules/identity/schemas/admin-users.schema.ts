import { BAN_REASON_MAX_LENGTH, EMAIL_MAX_LENGTH } from "@xsaas/app/config/constants.ts";
import { maxString, trimmedString, z, validationKey } from "@xsaas/saas-server/contracts/validation.ts";
import { adminTablePaginationFields, idField } from "@xsaas/saas-server/contracts/schemas/fields.ts";

const userIdField = idField(validationKey("userIdRequired"));

export const revokeUserConnectedAppSchema = z.object({
  userId: userIdField,
  grantId: idField(validationKey("required")),
});

export const removeUserFromTeamSchema = z.object({
  userId: userIdField,
  teamId: idField(validationKey("teamIdRequired")),
});

export const getUsersSchema = z.object({
  ...adminTablePaginationFields,
  // A substring match against the email column, so it can never usefully exceed one address.
  emailFilter: (maxString(EMAIL_MAX_LENGTH)).optional(),
  bannedOnly: z.boolean().optional(),
});

// The single declaration of what a ban or unban decision is. Both forms, both server actions, and
// both internal routes spread these fields, so the notification default exists exactly once in the
// codebase. A silent ban cannot stop being silent because a second schema drifted, and unban
// cannot quietly behave differently from ban.
export const banDecisionFields = {
  // Staff-only. Required. Never reaches an email payload — there is no field for it there.
  // Trimmed before the length checks, so a reason of pure whitespace is refused rather than stored.
  internalReason: trimmedString({ min: 1, max: BAN_REASON_MAX_LENGTH }),
  // Sent to the user verbatim. Optional: blank means the notice carries no reason block.
  externalReason: (maxString(BAN_REASON_MAX_LENGTH)).optional(),
  sendEmail: z.boolean().prefault(true),
};

/**
 * Server actions and client forms: the target travels in the input.
 *
 * Ban carries one field unban has no use for — the convenience checkbox that also adds the
 * account's address to the registration blocklist. The blocklist entry it creates is an ordinary
 * one; the two features stay separate.
 */
export const banUserSchema = z.object({
  userId: userIdField,
  ...banDecisionFields,
  alsoBlockEmail: z.boolean().prefault(false),
});

export const unbanUserSchema = z.object({ userId: userIdField, ...banDecisionFields });

// Input and output differ because `sendEmail` and `alsoBlockEmail` carry defaults: react-hook-form
// types the fields it holds from the INPUT, and the action receives the parsed OUTPUT. Both forms
// declare `useForm<Input, unknown, Output>` for that reason.
export type BanUserInput = z.input<typeof banUserSchema>;
export type BanUserSchema = z.output<typeof banUserSchema>;
export type UnbanUserInput = z.input<typeof unbanUserSchema>;
export type UnbanUserSchema = z.output<typeof unbanUserSchema>;
