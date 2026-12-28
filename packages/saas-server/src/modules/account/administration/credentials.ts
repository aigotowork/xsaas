import { getWorkspaceKind } from "@xsaas/saas-server/modules/workspaces/policy/index.ts";
import { isMembershipCurrentlyActive } from "@xsaas/saas-server/modules/teams/policy/index.ts";
/** @aiPurpose Compose staff account credential reads and revocations from explicit domain capabilities. */
import "server-only";
import type { RevokeCustomerApiKeyInput } from "@xsaas/saas-server/modules/identity/schemas/admin-customer-api-key.schema.ts";
import type { UserCredentialAdministration, AdminUserCredentials } from "./contracts";
import type { UserCredentialDependencies } from "./ports";
/** @aiPurpose Bind staff credential policy. @aiUsage Authorization precedes each guarded overview or mutation. */
export function createUserCredentialAdministration({ repo, access, oauth, teams, customerKeys }: UserCredentialDependencies): UserCredentialAdministration {
  return { getUserCredentials, revokeUserConnectedApp, revokeUserApiKey, removeUserFromTeam };
  async function getUserCredentials({ userId }: { userId: string }): Promise<AdminUserCredentials> {
    await access.requireAdmin();

    const [connectedApps, apiKeys, memberships] = await Promise.all([
      oauth.listConnectedAppsForUser({ userId }),
      repo.listUserApiKeys({ userId }),
      repo.listUserTeamMemberships({ userId }),
    ]);

    const resolveRoleName = await teams.createCustomRoleNameResolver(memberships);
    return { connectedApps, apiKeys, teams: memberships.map((membership) => ({
      membershipId: membership.id,
      kind: getWorkspaceKind(membership.team),
      personalOwnerId: membership.team.personalOwnerId,
      teamId: membership.teamId, teamName: membership.team.name, teamSlug: membership.team.slug,
      roleId: membership.roleId, roleName: resolveRoleName(membership), isSystemRole: membership.isSystemRole,
      isActive: isMembershipCurrentlyActive({ ...membership, personalOwnerId: membership.team.personalOwnerId }),
      joinedAt: membership.joinedAt,
    })) };
  }

  async function revokeUserConnectedApp({
    userId,
    grantId,
  }: {
    userId: string;
    grantId: string;
  }): Promise<{ success: true }> {
    await access.requireAdmin();

    await oauth.revokeConnectedAppForUser({ grantId, userId });

    return { success: true };
  }

  // Returns the key's team so the caller can invalidate the team page too: a team-scoped key is
  // listed on both admin pages, and either one can revoke it.
  async function revokeUserApiKey(input: RevokeCustomerApiKeyInput): Promise<{ success: true; teamId: string | null }> {
    return customerKeys.revokeCustomerApiKey(input);
  }

  async function removeUserFromTeam({
    userId,
    teamId,
  }: {
    userId: string;
    teamId: string;
  }) {
    await access.requireAdmin();

    return teams.deleteTeamMembership({ teamId, userId });
  }
}
