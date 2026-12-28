/** @aiPurpose Keep staff history filters and contextual record links in URL state. */
import { billingHistorySchema, type BillingAdminHistoryInput } from "@xsaas/saas-server/modules/billing/schemas/billing-admin.schema.ts";

/** @aiPurpose Parse bounded URL filters. @aiUsage Billing workspace page searchParams. */
export function parseBillingHistoryQuery(
  query: Record<string, string | string[] | undefined>,
): BillingAdminHistoryInput {
  const entries = Object.fromEntries(
    Object.entries(query).filter(
      ([, value]) => typeof value === "string" && value !== "",
    ),
  );
  return billingHistorySchema.parse({
    ...entries,
    from:
      typeof entries.from === "string" ? parseUtcDate(entries.from) : undefined,
    until:
      typeof entries.until === "string"
        ? parseUtcDate(entries.until)
        : undefined,
  });
}

function parseUtcDate(value: string): number {
  return Date.parse(/Z$|[+-]\d{2}:\d{2}$/.test(value) ? value : `${value}Z`);
}

/** @aiPurpose Preserve active scope and filters while paging or changing a history view. @aiUsage Pass the result to the localized Link. */
export function billingHistoryHref({
  workspaceId,
  input,
  changes = {},
}: {
  workspaceId: string;
  input: BillingAdminHistoryInput;
  changes?: Partial<BillingAdminHistoryInput>;
}): string {
  const values = { ...input, ...changes };
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(values)) {
    if (value !== undefined && value !== "") {
      query.set(
        key,
        typeof value === "number" ? new Date(value).toISOString() : value,
      );
    }
  }
  return `/admin/billing/workspaces/${encodeURIComponent(workspaceId)}?${query}`;
}

/** @aiPurpose Build a deep link that identifies a workspace record's exact scope. @aiUsage Fulfillment and operation links. */
export function billingRecordHref({
  workspaceId,
  kind,
  id,
  resource,
}: {
  workspaceId: string;
  kind: "fulfillments" | "operations";
  id: string;
  resource?: { kind: string; id: string };
}): string {
  const query = resource
    ? `?${new URLSearchParams({ resourceKind: resource.kind, resourceId: resource.id })}`
    : "";
  return `/admin/billing/workspaces/${encodeURIComponent(workspaceId)}/${kind}/${encodeURIComponent(id)}${query}`;
}
