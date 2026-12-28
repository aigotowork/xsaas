/** Parse the existing independent billing cursors without changing their workspace or filter identity. */
import { billingHistoryQuerySchema } from "@xsaas/saas-server/modules/api/schemas/billing-platform.schema.ts";
import { billingHistoryBrowserQuerySchema } from "@xsaas/saas-server/modules/billing/schemas/billing-platform.schema.ts";

export function parseHistorySearch({ search, workspaceId }: { search: URLSearchParams; workspaceId: string }) {
  const normalized: Record<string, string | undefined> = Object.fromEntries([...search].filter(([, value]) => value !== ""));
  normalized.workspaceId = workspaceId;
  for (const key of ["from", "until"]) {
    const value = normalized[key];
    if (value && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
      normalized[key] = `${value}T00:00:00.000Z`;
    }
  }
  const filters = billingHistoryQuerySchema.safeParse(normalized);
  const cursors = billingHistoryBrowserQuerySchema.safeParse(normalized);
  if (!filters.success || !cursors.success) {
    return null;
  }
  const { resourceKind, resourceId } = filters.data;
  return {
    normalized,
    filters: filters.data,
    cursors: cursors.data,
    target: { workspaceId, ...(resourceKind && resourceId ? { resource: { kind: resourceKind, id: resourceId } } : {}) },
  };
}
