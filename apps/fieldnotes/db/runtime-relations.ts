/** @aiPurpose Compose the selected Fieldnotes relations with the same table objects as native authentication. */
import { defineRelations } from "drizzle-orm";
import { userTable, accountTable, authSessionTable, authVerificationTable, passKeyCredentialTable } from "@xsaas/saas-server/modules/identity/storage/user-schema.ts";
import { teamTable, teamMembershipTable, teamRoleTable } from "@xsaas/saas-server/modules/teams/storage/team-schema.ts";

export const relations = defineRelations({
  userTable, accountTable, authSessionTable, authVerificationTable, passKeyCredentialTable,
  teamTable, teamMembershipTable, teamRoleTable,
}, (r) => ({
  userTable: {
    accounts: r.many.accountTable({ from: r.userTable.id, to: r.accountTable.userId }),
    sessions: r.many.authSessionTable({ from: r.userTable.id, to: r.authSessionTable.userId }),
    passkeys: r.many.passKeyCredentialTable({ from: r.userTable.id, to: r.passKeyCredentialTable.userId }),
  },
  accountTable: { user: r.one.userTable({ from: r.accountTable.userId, to: r.userTable.id, optional: false }) },
  authSessionTable: { user: r.one.userTable({ from: r.authSessionTable.userId, to: r.userTable.id, optional: false }) },
  passKeyCredentialTable: { user: r.one.userTable({ from: r.passKeyCredentialTable.userId, to: r.userTable.id, optional: false }) },
  teamTable: { memberships: r.many.teamMembershipTable({ from: r.teamTable.id, to: r.teamMembershipTable.teamId }) },
  teamMembershipTable: { team: r.one.teamTable({ from: r.teamMembershipTable.teamId, to: r.teamTable.id, optional: false }) },
}));
