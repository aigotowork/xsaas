/** @aiPurpose Preserve bounded commerce query scope, time and return paths across staff investigation. */
import { BILLING_QUERY_DEFAULT_DAYS, type BillingQueryInput } from "@xsaas/saas-server/modules/billing/queries/contracts.ts";
import { z } from "@xsaas/saas-server/contracts/validation.ts";
import { formatPrice } from "@xsaas/saas-server/runtime/utils/formatting/format-price.ts";
import { billingQueryEntries } from "@xsaas/saas-server/modules/billing/schemas/console/common.ts";
import { fulfillmentQuerySchema, purchaseQuerySchema, subscriptionQuerySchema } from "@xsaas/saas-server/modules/billing/schemas/console/commerce.ts";

const COMMERCE_ROOT = "/admin/billing";
const RETURN_PATH_MAX_LENGTH = 4096;
const DAY_MS = 86_400_000;

/** @aiPurpose Represent framework URL parameters without a second filter schema. @aiUsage Commerce RSC routes. */
export interface CommerceSearchParams {
  [key: string]: string | string[] | undefined;
}

/** @aiPurpose Read scalar URL state and freeze a default window for cursor stability. @aiUsage Normalize once at each commerce route. */
export function commerceSearch({ query, now = Date.now(), defaultWindow = true }: {
  query: CommerceSearchParams;
  now?: number;
  defaultWindow?: boolean;
}): Record<string, string> {
  const values: Record<string, string> = {};
  for (const [key, value] of Object.entries(query)) {
    if (typeof value === "string" && value !== "") {
      values[key] = value;
    }
  }
  if (defaultWindow) {
    values.from ??= new Date(now - BILLING_QUERY_DEFAULT_DAYS * DAY_MS).toISOString();
    values.until ??= new Date(now).toISOString();
  }
  return values;
}

/** @aiPurpose Validate URL scope and UTC dates against the domain's common query contract. @aiUsage Spread into each native commerce query input. */
export function commerceQuery(values: Record<string, string>): BillingQueryInput {
  const workspaceId = values.workspaceId;
  const resource = values.resourceKind || values.resourceId
    ? { kind: values.resourceKind, id: values.resourceId }
    : undefined;
  const kind = values.scope ?? (resource ? "target" : workspaceId ? "workspace" : "platform");
  const scope = kind === "target"
    ? { kind: "target", target: { workspaceId, resource } }
    : kind === "workspace"
      ? { kind: "workspace", workspaceId, includeResources: values.includeResources === "true" }
      : { kind };
  return z.object(billingQueryEntries).parse({
    scope,
    page: { limit: values.limit ? Number(values.limit) : undefined, cursor: values.cursor },
    time: values.from || values.until ? { from: utcTimestamp(values.from), until: utcTimestamp(values.until) } : undefined,
  });
}

/** @aiPurpose Validate purchase filters including fully qualified provider identity. @aiUsage Purchase collection RSC loader. */
export function commercePurchaseQuery(values: Record<string, string>) {
  return purchaseQuerySchema.parse({
    ...commerceQuery(values),
    purchaseId: values.purchaseId,
    actorEmail: values.actorEmail,
    memberEmail: values.memberEmail,
    productRef: values.productId || values.productRevision
      ? { id: values.productId, revision: Number(values.productRevision) }
      : undefined,
    status: values.status,
    provider: values.providerId || values.accountId || values.providerKind
      ? { provider: "stripe", accountId: values.accountId, mode: values.mode, kind: values.providerKind, id: values.providerId }
      : undefined,
  });
}

/** @aiPurpose Validate fulfillment filters without deriving execution state. @aiUsage Fulfillment collection RSC loader. */
export function commerceFulfillmentQuery(values: Record<string, string>) {
  return fulfillmentQuerySchema.parse({
    ...commerceQuery(values),
    fulfillmentId: values.fulfillmentId,
    sourceId: values.sourceId,
    sourceKind: values.sourceKind,
    packageRef: values.packageId || values.packageRevision
      ? { id: values.packageId, revision: Number(values.packageRevision) }
      : undefined,
    effectId: values.effectId,
    status: values.status,
    code: values.code,
    timeField: values.timeField,
    paymentFactId: values.paymentFactId,
  });
}

/** @aiPurpose Preserve native/legacy subscription source filters. @aiUsage Subscription collection RSC loader. */
export function commerceSubscriptionQuery(values: Record<string, string>) {
  return subscriptionQuerySchema.parse({
    ...commerceQuery(values), source: values.source, status: values.status,
    subscriptionId: values.subscriptionId, customerId: values.customerId,
  });
}

/** @aiPurpose Keep independent cursors and active filters in localized links. @aiUsage List paging and independent detail sections. */
export function commerceHref({ pathname, query, changes = {} }: {
  pathname: string;
  query: Record<string, string>;
  changes?: Record<string, string | undefined>;
}): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries({ ...query, ...changes })) {
    if (value !== undefined && value !== "") {
      params.set(key, value);
    }
  }
  return params.size ? `${pathname}?${params}` : pathname;
}

/** @aiPurpose Restrict investigation return links to this console. @aiUsage Validate returnTo before rendering a localized Link. */
export function commerceReturnTo(value: string | undefined): string | undefined {
  if (!value || value.length > RETURN_PATH_MAX_LENGTH || /[\\\r\n]/.test(value)) {
    return undefined;
  }
  try {
    const url = new URL(value, "https://console.invalid");
    const path = decodeURIComponent(url.pathname);
    if (!value.startsWith("/") || value.startsWith("//") || url.origin !== "https://console.invalid"
      || (path !== COMMERCE_ROOT && !path.startsWith(`${COMMERCE_ROOT}/`)) || /[\\\r\n]/.test(path)) {
      return undefined;
    }
    return `${url.pathname}${url.search}${url.hash}`;
  } catch {
    return undefined;
  }
}

/** @aiPurpose Show UTC instants without mistaking an unknown time for zero. @aiUsage Commerce detail and table values. */
export function commerceDate(value: number | null): string {
  return value === null ? "—" : new Date(value).toISOString();
}

/** @aiPurpose Format a stored smallest-unit price using the currency's fraction digits. @aiUsage Fixed terms and explicit reversal amounts; never infer cash received. */
export function commerceMoney({ amountMinor, currency, locale }: { amountMinor: number; currency: string; locale: string }): string {
  return formatPrice({ amount: amountMinor, currency, locale, currencyDisplay: "code", trailingZeroes: true });
}

function utcTimestamp(value: string | undefined): number {
  return value ? Date.parse(/Z$|[+-]\d{2}:\d{2}$/.test(value) ? value : `${value}Z`) : Number.NaN;
}
