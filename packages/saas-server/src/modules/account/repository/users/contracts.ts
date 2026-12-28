/** @aiPurpose Define staff user projections and durable role persistence. */
import type { UserRole } from "@xsaas/saas-server/modules/identity/policy/roles.ts";
import type { AdminUserQuery, AdminUserPage, AdminUserSummary, AdminUserDetail } from "@xsaas/saas-server/modules/account/administration/model.ts";

export interface UserAdministrationRepo {
  listAdminUsers(input: AdminUserQuery): Promise<AdminUserPage>;
  getAdminUserSummary(input: { userId: string }): Promise<AdminUserSummary | undefined>;
  getAdminUserDetail(input: { userId: string }): Promise<AdminUserDetail | undefined>;
  findBanState(input: { userId: string }): Promise<{ bannedAt: Date | null } | undefined>;
  writeRole(input: { userId: string; role: UserRole }): Promise<boolean>;
}
