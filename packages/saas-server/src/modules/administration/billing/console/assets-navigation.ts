/** @aiPurpose Parse staff URL filters and preserve their exact scope on contextual navigation. */
import type { OperationQueryInput, BillingQueryScope } from "@xsaas/saas-server/modules/billing/queries/index.ts";
import { operationQuerySchema } from "@xsaas/saas-server/modules/billing/schemas/console/assets.ts";
import { commerceReturnTo } from "./commerce-presentation";

/** @aiPurpose Parse bounded UTC filters from a console URL. @aiUsage Platform operation route. */
export function parseOperationQuery(query: Record<string, string | string[] | undefined>): OperationQueryInput {
  const value = (key: string) => operationQueryValue({ query, key });
  const scopeKind = value("scope") ?? "platform";
  const resourceKind = value("resourceKind");
  const resourceId = value("resourceId");
  const scope = operationScope({ scopeKind, resourceKind, resourceId, workspaceId: () => value("workspaceId") });
  if (!["platform", "workspace", "resources", "target"].includes(scopeKind)) {
    throw new Error("invalid_billing_scope");
  }
  const from = value("from");
  const until = value("until");
  const meterId = value("meterId");
  const meterRevision = value("meterRevision");
  return operationQuerySchema.parse({
    scope, page: { limit: 25, cursor: value("cursor") },
    time: operationTimeWindow({ from, until }),
    operationId: value("operationId"), correlationId: value("correlationId"), businessOperation: value("businessOperation"),
    meterRef: meterId || meterRevision ? { id: meterId, revision: Number(meterRevision) } : undefined,
    state: value("state"), timeField: value("timeField"),
  });
}

/** @aiPurpose Serialize supported filters and scope without losing resource identity. @aiUsage Cursor links and return paths. */
export function operationsHref({ input, cursor }: { input: OperationQueryInput; cursor?: string | null }): string {
  const query = scopeSearch(input.scope);
  const fields = { operationId: input.operationId, correlationId: input.correlationId, businessOperation: input.businessOperation,
    state: input.state, timeField: input.timeField, meterId: input.meterRef?.id, meterRevision: input.meterRef?.revision,
    from: input.time ? new Date(input.time.from).toISOString() : undefined,
    until: input.time ? new Date(input.time.until).toISOString() : undefined,
    cursor: cursor === undefined ? input.page?.cursor : cursor ?? undefined };
  for (const [key, value] of Object.entries(fields)) {
    if (value !== undefined) {
      query.set(key, String(value));
    }
  }
  return `/admin/billing/operations?${query}`;
}

/** @aiPurpose Preserve the source result set on an exact operation detail link. @aiUsage Operation list rows. */
export function operationDetailHref({ operationId, returnTo }: { operationId: string; returnTo: string }): string {
  return `/admin/billing/operations/${encodeURIComponent(operationId)}?${new URLSearchParams({ back: returnTo })}`;
}

/** @aiPurpose Accept only local billing result return URLs. @aiUsage Operation detail back link. */
export function operationReturnHref(value: unknown): string {
  return commerceReturnTo(typeof value === "string" ? value : undefined) ?? "/admin/billing/operations";
}

function scopeSearch(scope: BillingQueryScope): URLSearchParams {
  if (scope.kind === "platform") {
    return new URLSearchParams({ scope: "platform" });
  }
  if (scope.kind === "workspace") {
    return new URLSearchParams({ scope: scope.includeResources ? "resources" : "workspace", workspaceId: scope.workspaceId });
  }
  return new URLSearchParams({ scope: "target", workspaceId: scope.target.workspaceId,
    ...(scope.target.resource ? { resourceKind: scope.target.resource.kind, resourceId: scope.target.resource.id } : {}) });
}

function parseUtcTimestamp(value: string): number {
  return Date.parse(/Z$|[+-]\d{2}:\d{2}$/.test(value) ? value : `${value}Z`);
}

function operationQueryValue({ query, key }: { query: Record<string, string | string[] | undefined>; key: string }) {
  if (Array.isArray(query[key])) {
    throw new Error("invalid_billing_filter");
  }
  return typeof query[key] === "string" && query[key] !== "" ? query[key] : undefined;
}

function operationScope({ scopeKind, resourceKind, resourceId, workspaceId }: {
  scopeKind: string; resourceKind: string | undefined; resourceId: string | undefined; workspaceId: () => string | undefined;
}) {
  if (scopeKind === "platform") {
    return { kind: "platform" };
  }
  if (scopeKind === "target") {
    return { kind: "target", target: { workspaceId: workspaceId(), ...(resourceKind || resourceId ? { resource: { kind: resourceKind, id: resourceId } } : {}) } };
  }
  return { kind: "workspace", workspaceId: workspaceId(), includeResources: scopeKind === "resources" };
}

function operationTimeWindow({ from, until }: { from: string | undefined; until: string | undefined }) {
  if (!from && !until) {
    return undefined;
  }
  return { from: from ? parseUtcTimestamp(from) : NaN, until: until ? parseUtcTimestamp(until) : NaN };
}
