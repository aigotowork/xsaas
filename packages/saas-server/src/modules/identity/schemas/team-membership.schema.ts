import { emailString, z, validationKey } from "@xsaas/saas-server/contracts/validation.ts";
import { idField, teamIdField, tokenField } from "@xsaas/saas-server/contracts/schemas/fields.ts";

// `emailString()` carries EMAIL_MAX_LENGTH itself, so this is the shared rule with nothing added.
const teamMemberEmailField = emailString();

// The invite dialog collects only the email; the action adds team + role. Both sides share
// one email rule so client and server can never drift apart.
export const inviteMemberFormSchema = z.object({
  email: teamMemberEmailField,
});

export type InviteMemberFormSchema = z.output<typeof inviteMemberFormSchema>;

export const inviteUserSchema = z.object({
  teamId: teamIdField(),
  email: teamMemberEmailField,
  roleId: idField(validationKey("roleRequired")),
  isSystemRole: z.boolean().prefault(true),
});

export const removeMemberSchema = z.object({
  teamId: teamIdField(),
  userId: idField(validationKey("userIdRequired")),
});

// Dashboard acceptance addresses invitations by id + the session's verified email, never by a
// bearer token.
export const invitationIdSchema = z.object({
  invitationId: idField(validationKey("invitationIdRequired")),
});

export const revokeTeamInvitationSchema = z.object({
  teamId: teamIdField(),
  invitationId: idField(validationKey("invitationIdRequired")),
});

export type RevokeTeamInvitationSchema = z.output<typeof revokeTeamInvitationSchema>;

export const teamInviteSchema = z.object({
  token: tokenField(validationKey("invitationTokenRequired")),
});
