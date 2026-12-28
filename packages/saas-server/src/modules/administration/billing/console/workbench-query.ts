/** @aiPurpose Keep exception, event and review filters in bounded URL state. */
import { maxString } from "@xsaas/saas-server/contracts/validation.ts";
import { BILLING_QUERY_DEFAULT_DAYS, BILLING_QUERY_CURSOR_MAX_LENGTH, type BillingQueryScope } from "@xsaas/saas-server/modules/billing/queries/contracts.ts";
import { billingAuditQuerySchema, billingExceptionQuerySchema, billingReviewQuerySchema } from "@xsaas/saas-server/modules/billing/schemas/console/workbench.ts";

export interface WorkbenchSearchParams {
  [key: string]: string | string[] | undefined;
}

/** @aiPurpose Parse one exception query with an explicit observation instant. @aiUsage Workbench server route. */
export function parseWorkbenchQuery({
  query,
  now = Date.now(),
}: {
  query: WorkbenchSearchParams;
  now?: number;
}) {
  return billingExceptionQuerySchema.parse({
    ...commonQuery({ query, now }),
    category: value({ query, key: "category" }) ?? "fulfillment_blocked",
    observedAt: value({ query, key: "observedAt" })
      ? Number(value({ query, key: "observedAt" }))
      : now,
  });
}

/** @aiPurpose Parse sequence audit filters with a declared timestamp basis. @aiUsage Audit route. */
export function parseWorkbenchAuditQuery({
  query,
  now = Date.now(),
}: {
  query: WorkbenchSearchParams;
  now?: number;
}) {
  const objectKind = value({ query, key: "objectKind" });
  const objectId = value({ query, key: "objectId" });
  return billingAuditQuerySchema.parse({
    ...commonQuery({ query, now }),
    timeField: value({ query, key: "timeField" }) ?? "recorded",
    actorId: value({ query, key: "actorId" }),
    actorKind: value({ query, key: "actorKind" }),
    action: value({ query, key: "action" }),
    sourceId: value({ query, key: "sourceId" }),
    outcome: value({ query, key: "outcome" }),
    object:
      objectKind || objectId ? { kind: objectKind, id: objectId } : undefined,
  });
}

/** @aiPurpose Parse recorded review filters. @aiUsage Review audit and original-object history. */
export function parseWorkbenchReviewQuery({
  query,
  now = Date.now(),
}: {
  query: WorkbenchSearchParams;
  now?: number;
}) {
  const kind = value({ query, key: "subjectKind" });
  const id = value({ query, key: "subjectId" });
  return billingReviewQuerySchema.parse({
    ...commonQuery({ query, now }),
    actorId: value({ query, key: "actorId" }),
    decision: value({ query, key: "decision" }),
    subject: kind || id ? { kind, id } : undefined,
  });
}

/** @aiPurpose Retain filters while replacing or dropping a cursor. @aiUsage Paging links and original-result return links. */
export function workbenchHref({
  path = "/admin/billing",
  query,
  changes = {},
}: {
  path?: string;
  query: WorkbenchSearchParams;
  changes?: Record<string, string | undefined>;
}) {
  const params = new URLSearchParams();
  for (const [key, entry] of Object.entries({ ...query, ...changes })) {
    if (typeof entry === "string" && entry !== "") {
      params.set(key, entry);
    }
  }
  return `${path}${params.size ? `?${params}` : ""}`;
}

/** @aiPurpose Link an exception to its review and original-object context. @aiUsage Queue and review audit rows. */
export function workbenchReviewHref({
  kind,
  id,
  returnTo,
}: {
  kind: string;
  id: string;
  returnTo: string;
}) {
  return `/admin/billing/reviews/${encodeURIComponent(kind)}/${encodeURIComponent(id)}?${new URLSearchParams({ returnTo })}`;
}

function commonQuery({
  query,
  now,
}: {
  query: WorkbenchSearchParams;
  now: number;
}) {
  const kind = value({ query, key: "scope" }) ?? "platform";
  let scope: BillingQueryScope;
  if (kind === "workspace") {
    scope = {
      kind,
      workspaceId: value({ query, key: "workspaceId" }) ?? "",
      includeResources: value({ query, key: "includeResources" }) === "true",
    };
  } else if (kind === "target") {
    const resourceKind = value({ query, key: "resourceKind" });
    const resourceId = value({ query, key: "resourceId" });
    scope = billingExceptionQuerySchema.shape.scope.parse({
      kind,
      target: {
        workspaceId: value({ query, key: "workspaceId" }) ?? "",
        ...(resourceKind || resourceId
          ? { resource: { kind: resourceKind, id: resourceId } }
          : {}),
      },
    });
  } else {
    // Validate unknown scope strings rather than silently broadening them to the platform.
    scope = billingExceptionQuerySchema.shape.scope.parse({ kind });
  }
  const from = value({ query, key: "from" });
  const until = value({ query, key: "until" });
  return {
    scope,
    page: {
      limit: value({ query, key: "limit" })
        ? Number(value({ query, key: "limit" }))
        : undefined,
      cursor: value({ query, key: "cursor" }),
    },
    time: {
      from: from
        ? parseDate(from)
        : Math.max(0, now - BILLING_QUERY_DEFAULT_DAYS * 86_400_000),
      until: until ? parseDate(until) : now + 1,
    },
  };
}

function value({ query, key }: { query: WorkbenchSearchParams; key: string }) {
  const entry = query[key];
  if (Array.isArray(entry)) {
    throw new Error("billing_duplicate_query_parameter");
  }
  return entry === "" || entry === undefined
    ? undefined
    : (maxString(BILLING_QUERY_CURSOR_MAX_LENGTH)).parse(entry);
}

function parseDate(raw: string) {
  const input = (maxString(40)).parse(raw);
  return Date.parse(/Z$|[+-]\d{2}:\d{2}$/.test(input) ? input : `${input}Z`);
}
