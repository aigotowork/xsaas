import { DEFAULT_ADMIN_TABLE_PAGE_SIZE, ID_MAX_LENGTH } from "@xsaas/app/config/constants.ts";
import { API_KEY_AUDIT_REASON_MAX_LENGTH } from "@xsaas/saas-server/modules/api-keys/audit-contracts.ts";
import { maxString, trimmedString, z } from "@xsaas/saas-server/contracts/validation.ts";
import { idField } from "@xsaas/saas-server/contracts/schemas/fields.ts";

export const CUSTOMER_KEY_PAGE_SIZE_MAX = 100;
export const CUSTOMER_KEY_PAGE_MAX = 10000;

export const adminCustomerApiKeyQuerySchema = z.object({
  page: z.coerce.number().int().min(1).max(CUSTOMER_KEY_PAGE_MAX).prefault(1),
  pageSize: z.coerce.number().int().min(1).max(CUSTOMER_KEY_PAGE_SIZE_MAX).prefault(DEFAULT_ADMIN_TABLE_PAGE_SIZE),
  userId: maxString(ID_MAX_LENGTH).trim().prefault(""),
  teamId: maxString(ID_MAX_LENGTH).trim().prefault(""),
  query: maxString(ID_MAX_LENGTH).trim().prefault(""),
  view: z.enum(["keys", "history"]).prefault("keys"),
  status: z.enum(["all", "active", "expired", "revoked"]).prefault("all"),
  keyId: idField().optional(),
  auditPage: z.coerce.number().int().min(1).max(CUSTOMER_KEY_PAGE_MAX).prefault(1),
}).refine((input) => input.view === "history" ? input.status !== "active" : input.status !== "revoked");

export const revokeCustomerApiKeySchema = z.object({
  userId: idField(),
  keyId: idField(),
  reason: trimmedString({ min: 1, max: API_KEY_AUDIT_REASON_MAX_LENGTH }),
});

export type AdminCustomerApiKeyQuery = z.output<typeof adminCustomerApiKeyQuerySchema>;
export type RevokeCustomerApiKeyInput = z.output<typeof revokeCustomerApiKeySchema>;
