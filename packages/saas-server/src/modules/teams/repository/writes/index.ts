/** @aiPurpose Expose conditional D1 write primitives shared by team and personal workspace repositories. */
export {
  bothGuards, buildInvitationAcceptance, buildInvitationInsert, buildMembershipInsert, buildMembershipReactivation, buildTeamInsert,
  isUniqueConstraintError, VERIFIED_UNBANNED_USER_PREDICATE, whenEligiblePersonalOwner, whenTeamExists,
  withinJoinedTeamCap, withinOwnedTeamCap, withinSeatCap,
} from "./client";
