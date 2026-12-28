import { TEAM_DESCRIPTION_MAX_LENGTH, TEAM_NAME_MAX_LENGTH } from "@xsaas/app/config/constants.ts";
import { encodeValidationMessage, maxString, trimmedString, z, validationKey } from "@xsaas/saas-server/contracts/validation.ts";
import { teamIdField } from "@xsaas/saas-server/contracts/schemas/fields.ts";

const TEAM_NAME_REQUIRED_MESSAGE = validationKey("teamNameRequired");

const teamNameField = trimmedString({
  min: 1,
  max: TEAM_NAME_MAX_LENGTH,
  minMessage: TEAM_NAME_REQUIRED_MESSAGE,
  maxMessage: encodeValidationMessage("teamNameMaxLength", { max: TEAM_NAME_MAX_LENGTH }),
});

const teamDescriptionField = maxString(
  TEAM_DESCRIPTION_MAX_LENGTH,
  encodeValidationMessage("descriptionMaxLength", { max: TEAM_DESCRIPTION_MAX_LENGTH }),
);

// No `avatarUrl`: team avatars have no UI yet, and `createTeam` writes whatever it is given
// straight to an <img src> rendered for every member. Add it back with the upload flow.
export const createTeamSchema = z.object({
  name: teamNameField,
  description: teamDescriptionField.optional(),
});

export type CreateTeamSchema = z.output<typeof createTeamSchema>;

export const renameTeamSchema = z.object({
  teamId: teamIdField(),
  name: teamNameField,
});

export type RenameTeamSchema = z.output<typeof renameTeamSchema>;
