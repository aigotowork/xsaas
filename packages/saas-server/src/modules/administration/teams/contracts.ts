/** @aiPurpose Declare staff workspace reads and required dependencies. */
import type { TeamAdministration } from "@xsaas/saas-server/modules/teams/index.ts";
import type { AdminTeamRepo } from "@xsaas/saas-server/modules/teams/repository/index.ts";
import type { AdminTeamSectionList, AdminTeamPage, AdminTeamMember, AdminTeamInvitation, AdminTeamApiKey, AdminTeamHeader, AdminTeamListInput } from "./model/index";

/** @aiPurpose Read staff workspace projections. @aiUsage Call only after a live staff guard; these trusted reads grant no authorization. Supply one reader per request or task. */
export interface AdminTeamReader {
  listAdminTeams(input: AdminTeamListInput): Promise<AdminTeamPage>;
  getAdminTeamHeader(input: { teamId: string }): Promise<AdminTeamHeader>;
  listTeamMembers(input: { teamId: string }): Promise<AdminTeamSectionList<AdminTeamMember>>;
  listTeamInvitations(input: { teamId: string }): Promise<AdminTeamSectionList<AdminTeamInvitation>>;
  listTeamApiKeys(input: { teamId: string }): Promise<AdminTeamSectionList<AdminTeamApiKey>>;
}

export interface AdminTeamReaderDependencies {
  repo: AdminTeamRepo;
  roles: Pick<TeamAdministration, "createCustomRoleNameResolver">;
  now: () => Date;
}
