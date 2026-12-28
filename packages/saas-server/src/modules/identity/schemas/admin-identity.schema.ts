/** @aiPurpose Bound browser-only staff session queries and owner-scoped revocation commands. */
import { ADMIN_IDENTITY_LIMITS } from "@xsaas/saas-server/modules/identity/policy/admin-identity.ts";
import { z, validationKey } from "@xsaas/saas-server/contracts/validation.ts";
import { idField, sessionIdField } from "@xsaas/saas-server/contracts/schemas/fields.ts";

export const adminUserSessionsSchema = z.object({
  userId: idField(validationKey("userIdRequired")),
  page: z.number().int().min(1).max(ADMIN_IDENTITY_LIMITS.maxSessionPage).prefault(1),
});

export const revokeAdminUserSessionSchema = z.object({
  userId: idField(validationKey("userIdRequired")),
  sessionId: sessionIdField(),
});

export type AdminUserSessionsQuery = z.output<typeof adminUserSessionsSchema>;
export type RevokeAdminUserSessionInput = z.output<typeof revokeAdminUserSessionSchema>;
