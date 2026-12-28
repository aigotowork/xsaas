/** @aiPurpose Expose semantic shared-team persistence. */
export { createTeamRepo } from "./client";
export { createTrialReservationRepo } from "./trials";
export { createAdminTeamRepo } from "./admin-client";
export type { TeamRepo, InvitationWrite, MembershipAcceptanceWrite, StoredRole, StoredMembership, ListedMembership, StoredInvitation } from "./contracts";
export type { AdminTeamRepo, TrialReservationRepo } from "./contracts";
export { getActiveMembershipSql } from "./membership";
export { createTeamMembersQuery } from "./members-query";
export { createPendingTeamInvitationsQuery, createPendingUserInvitationsQuery } from "./invitations-query";
