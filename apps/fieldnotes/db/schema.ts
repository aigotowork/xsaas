/** @aiPurpose Keep historical Fieldnotes DDL separate from its selected runtime relations. */
export { relations } from "./runtime-relations.ts";
export {
  userTable, passKeyCredentialTable, accountTable, authSessionTable, authVerificationTable,
  bannedEmailTable, teamTable, teamMembershipTable, teamRoleTable, teamInvitationTable,
} from "./historical-identity.ts";
export * from "@xsaas/saas-server/modules/email/storage/email-schema.ts";
export { noteTable } from "./note-schema.ts";
