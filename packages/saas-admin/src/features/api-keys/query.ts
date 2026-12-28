import { adminCustomerApiKeyQuerySchema, type AdminCustomerApiKeyQuery } from "@xsaas/saas-server/modules/identity/schemas/admin-customer-api-key.schema.ts";

export function customerKeyPath({ query, changes }: { query: AdminCustomerApiKeyQuery; changes: Partial<AdminCustomerApiKeyQuery> }): string {
  const next = adminCustomerApiKeyQuerySchema.parse({ ...query, ...changes });
  const params = new URLSearchParams();
  for (const [name, value] of Object.entries(next)) {
    if (value !== undefined && value !== "") {
      params.set(name, String(value));
    }
  }
  return `/admin/api-keys?${params}`;
}
