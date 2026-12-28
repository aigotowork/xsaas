import { z } from "@xsaas/saas-server/contracts/validation.ts";
import { nullableIsoDateSchema } from "@xsaas/saas-server/modules/api/schemas/common.schema.ts";

export const teamMemberSchema = z.object({
  membershipId: z.string(),
  userId: z.string(),
  // Nullable in D1: an account can exist without an email address.
  email: z.string().nullable(),
  firstName: z.string().nullable(),
  lastName: z.string().nullable(),
  avatar: z.string().nullable(),
  roleId: z.string(),
  // Null for system roles: their display name is a localized label, not stored data.
  roleName: z.string().nullable(),
  isSystemRole: z.boolean(),
  isActive: z.boolean(),
  joinedAt: nullableIsoDateSchema,
});

export const teamMemberListSchema = z.array(teamMemberSchema);
