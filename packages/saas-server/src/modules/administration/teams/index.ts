/** @aiPurpose Expose the native trusted staff workspace reader and safe projections. */
export type { AdminTeamReader } from "./contracts";
export type { AdminTeamSectionList, AdminTeamMemberPreview, AdminTeamSummary, AdminTeamPage, AdminTeamMember, AdminTeamInvitation, AdminTeamApiKey, AdminTeamHeader, AdminTeamListInput } from "./model/index";
export type { AdminTeamReaderDependencies } from "./contracts";
export { createAdminTeamReader } from "./reader";
