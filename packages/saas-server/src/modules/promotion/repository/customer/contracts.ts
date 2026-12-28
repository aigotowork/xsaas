export interface PersonalCustomerAuthority {
  user: { id: string; emailVerified: boolean; bannedAt: Date | null; createdAt: Date };
  workspace: { id: string; personalOwnerId: string | null; membership: { isSystemRole: boolean; roleId: string; isActive: boolean; expiresAt: Date | null } | null } | null;
}
export interface PromotionCustomerRepo {
  readPersonalAuthority(input: { userId: string }): Promise<PersonalCustomerAuthority | null>;
}
