import { SYSTEM_ROLES_ENUM } from "@xsaas/saas-server/modules/teams/policy/team-roles.ts";
import { z } from "@xsaas/saas-server/contracts/validation.ts";
import { isoDateSchema } from "@xsaas/saas-server/modules/api/schemas/common.schema.ts";
import { inviteUserSchema } from "@xsaas/saas-server/modules/identity/schemas/team-membership.schema.ts";

const invitationBody = inviteUserSchema.omit({ "teamId": true });

// The role an omitted `roleId` resolves to: the least-privileged role every team has, so a
// caller who only wants to add someone never has to discover an id first.
export const DEFAULT_INVITATION_ROLE_ID: string = SYSTEM_ROLES_ENUM.MEMBER;

// `teamId` comes from the path; the body carries only what identifies the invitee and role.
// `roleId` reuses the shared field rule but becomes optional here — the dashboard always sends
// one, while an agent inviting over the API has no way to guess a value without listTeamRoles.
export const createInvitationSchema = z.object({
  ...invitationBody.shape,
  roleId: invitationBody.shape.roleId.prefault(DEFAULT_INVITATION_ROLE_ID),
});

export const invitationSchema = z.object({
  id: z.string(),
  email: z.string(),
  roleId: z.string(),
  roleName: z.string().nullable(),
  isSystemRole: z.boolean(),
  createdAt: isoDateSchema,
  expiresAt: isoDateSchema,
});

export const invitationListSchema = z.array(invitationSchema);

const teamRoleSchema = z.object({
  // Pass this back as `roleId` to createTeamInvitation, with the matching `isSystemRole`.
  roleId: z.string(),
  // Custom roles carry a user-defined name; system roles report null and are labelled from the id.
  name: z.string().nullable(),
  isSystemRole: z.boolean(),
  isAssignable: z.boolean(),
  permissions: z.array(z.string()),
});

export const teamRoleListSchema = z.array(teamRoleSchema);
