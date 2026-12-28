import { BAN_REASON_MAX_LENGTH, EMAIL_MAX_LENGTH, TEAM_NAME_MAX_LENGTH } from "@xsaas/app/config/constants.ts";
import { encodeValidationMessage, maxString, minMaxString, trimmedString, z, validationKey } from "@xsaas/saas-server/contracts/validation.ts";
import { adminTablePaginationFields, idField } from "@xsaas/saas-server/contracts/schemas/fields.ts";

const teamIdField = idField(validationKey("teamIdRequired"));
const userIdField = idField(validationKey("userIdRequired"));

export const getTeamsSchema = z.object({
  ...adminTablePaginationFields,
  // Matched as a substring against the team name, the slug, and member emails, so the longest of
  // those columns is the useful ceiling.
  search: (maxString(EMAIL_MAX_LENGTH)).optional(),
});

export const setTeamNameSchema = z.object({
  teamId: teamIdField,
  name: trimmedString({
    min: 1,
    max: TEAM_NAME_MAX_LENGTH,
    minMessage: validationKey("teamNameRequired"),
    maxMessage: encodeValidationMessage("teamNameMaxLength", { max: TEAM_NAME_MAX_LENGTH }),
  }),
});

export type SetTeamNameSchema = z.output<typeof setTeamNameSchema>;

export const removeTeamMemberSchema = z.object({
  teamId: teamIdField,
  userId: userIdField,
});

export const cancelTeamSubscriptionSchema = z.object({
  teamId: teamIdField,
  // Reaches Stripe as `cancellation_details.comment`, so it becomes part of the billing record.
  // Required: an unexplained staff cancellation is not something finance can reconstruct later.
  reason: minMaxString({
    min: 1,
    max: BAN_REASON_MAX_LENGTH,
    minMessage: validationKey("required"),
  }),
});

export type CancelTeamSubscriptionSchema = z.output<typeof cancelTeamSubscriptionSchema>;
