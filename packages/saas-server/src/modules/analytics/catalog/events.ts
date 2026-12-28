/** @aiPurpose Own event validation and the single source of classification, capability and producer-wiring metadata. */
import { ANALYTICS_LIMITS, ANALYTICS_VALUES, type AnalyticsEvent, type AnalyticsEventName, type AnalyticsEventSource, type AnalyticsPolicy } from "../contracts";

const COMMON_FIELDS = ["app_locale"] as const;
const ITEM_FIELDS = ["currency", "items"] as const;
const PRICING_PRODUCER_LOCATIONS = [
  "src/app/[locale]/(marketing)/pricing/_components/pricing-offers.tsx",
  "src/app/[locale]/(marketing)/pricing/_components/pricing-analytics-card.tsx",
  "src/lib/analytics/browser/reporting.ts",
  "src/app/[locale]/_components/runtime/analytics/browser/collector-runtime.ts",
] as const;
const TRANSACTION_PATTERN = /^[a-z][a-z0-9_-]{0,15}:(?:invoice:in_|payment_intent:pi_|charge:ch_|checkout:cs_)[A-Za-z0-9_]+$/;
const UNSAFE_TEXT = /[@:/?&#%\\\u0000-\u001f\u007f]|\b(?:user|team|workspace|customer|token|secret|cus|acct|evt|price|prod|sub|pm|pi|ch|cs|in)_[a-z0-9]/i;

type AnalyticsEventCategory = "account" | "collaboration" | "commerce" | "content";
export type AnalyticsCapability = "accounts" | "email_verification" | "workspaces" | "invitations" | "catalog" | "checkout" | "payments" | "refunds" | "search";
export type AnalyticsWiringStatus = "wired" | "product_extension";
export type AnalyticsWiringLimitation = "approved_routes" | "declared_ctas" | "search_completion_required" | "pricing_only" | "viewport_per_card" | "billing_link_only" | "explicit_workspace_only" | "browser_attribution" | "native_commerce_only" | "product_detail_required";

interface AnalyticsEventWiring {
  status: AnalyticsWiringStatus;
  locations: readonly string[];
  limitations: readonly AnalyticsWiringLimitation[];
}

function eventDefinition<const R extends readonly string[], const O extends readonly string[]>({ source, category, requiredCapabilities = [], wiring, required, optional, keyEvent = false, recommended = false, fact }: {
  source: AnalyticsEventSource; category: AnalyticsEventCategory; requiredCapabilities?: readonly AnalyticsCapability[];
  wiring: AnalyticsEventWiring; required: R; optional: O; keyEvent?: boolean; recommended?: boolean; fact: string;
}) {
  return { source, category, requiredCapabilities, wiring, required, optional: [...COMMON_FIELDS, ...optional], keyEvent, recommended, fact };
}

export const ANALYTICS_EVENTS = {
  page_view: eventDefinition({ source: "browser", category: "content", requiredCapabilities: [],
    wiring: { status: "wired", locations: ["src/app/[locale]/_components/runtime/analytics/browser/collector-runtime.ts", "src/lib/analytics/browser/navigation.ts"], limitations: ["approved_routes"] }, required: ["page_location", "page_title", "page_type"], optional: ["page_referrer"], fact: "Consented current page or committed pathname navigation; exclude query/hash-only changes." }),
  cta_click: eventDefinition({ source: "browser", category: "content", requiredCapabilities: [],
    wiring: { status: "wired", locations: ["src/lib/analytics/browser/interactions.ts"], limitations: ["declared_ctas"] }, required: ["cta_id", "placement"], optional: [], fact: "Activation of a registered enabled CTA; not the subsequent business result." }),
  site_search: eventDefinition({ source: "browser", category: "content", requiredCapabilities: ["search"],
    wiring: { status: "product_extension", locations: [], limitations: ["search_completion_required"] }, required: ["search_scope", "result_count_bucket"], optional: [], fact: "A submitted search completed; no autocomplete, raw query or search_term." }),
  sign_up: eventDefinition({ source: "auth", category: "account", requiredCapabilities: ["accounts"],
    wiring: { status: "wired", locations: ["src/lib/auth/analytics.ts"], limitations: ["browser_attribution"] }, required: ["method"], optional: [], keyEvent: true, recommended: true, fact: "First durable account insert through native signup or OAuth; subsequent mail/session failure does not undo it. Existing accounts, OAuth linking and Passkey enrollment excluded." }),
  login: eventDefinition({ source: "auth", category: "account", requiredCapabilities: ["accounts"],
    wiring: { status: "wired", locations: ["src/lib/auth/analytics.ts"], limitations: ["browser_attribution"] }, required: ["method"], optional: [], recommended: true, fact: "Existing account's explicit authentication established a session; signup, session refresh and hydration excluded." }),
  email_verified: eventDefinition({ source: "auth", category: "account", requiredCapabilities: ["accounts", "email_verification"],
    wiring: { status: "wired", locations: ["src/lib/auth/analytics.ts"], limitations: ["browser_attribution"] }, required: [], optional: ["method"], fact: "Valid token or trusted provider verified-email claim caused the first durable verified state." }),
  workspace_created: eventDefinition({ source: "workspace", category: "collaboration", requiredCapabilities: ["workspaces"],
    wiring: { status: "wired", locations: ["src/lib/teams/service.ts", "src/lib/analytics/producers/account-workspace/facts.ts"], limitations: ["explicit_workspace_only", "browser_attribution"] }, required: ["workspace_type"], optional: [], fact: "Explicit user-requested workspace creation committed; automatic bootstrap excluded." }),
  invite_sent: eventDefinition({ source: "workspace", category: "collaboration", requiredCapabilities: ["workspaces", "invitations"],
    wiring: { status: "wired", locations: ["src/lib/teams/invitations/service.ts"], limitations: ["browser_attribution"] }, required: ["workspace_type"], optional: ["member_role"], fact: "New invitation insert committed; pending resend, unique collision and blocklist refusal excluded. Mail delivery is separate." }),
  invite_accepted: eventDefinition({ source: "workspace", category: "collaboration", requiredCapabilities: ["workspaces", "invitations"],
    wiring: { status: "wired", locations: ["src/lib/teams/invitations/service.ts"], limitations: ["browser_attribution"] }, required: ["workspace_type"], optional: ["member_role"], fact: "Verified invitation caused new membership or inactive membership reactivation; existing active membership/replay excluded." }),
  view_item_list: eventDefinition({ source: "browser", category: "commerce", requiredCapabilities: ["catalog"],
    wiring: { status: "wired", locations: PRICING_PRODUCER_LOCATIONS, limitations: ["pricing_only", "viewport_per_card"] }, required: [...ITEM_FIELDS, "item_list_id"], optional: [], recommended: true, fact: "A published purchasable list was actually displayed; prefetch excluded." }),
  view_item: eventDefinition({ source: "browser", category: "commerce", requiredCapabilities: ["catalog"],
    wiring: { status: "product_extension", locations: [], limitations: ["product_detail_required"] }, required: ITEM_FIELDS, optional: [], recommended: true, fact: "Published purchasable item details were actually viewed; list-only exposure excluded." }),
  select_item: eventDefinition({ source: "browser", category: "commerce", requiredCapabilities: ["catalog"],
    wiring: { status: "wired", locations: PRICING_PRODUCER_LOCATIONS, limitations: ["pricing_only", "billing_link_only"] }, required: [...ITEM_FIELDS, "item_list_id"], optional: [], recommended: true, fact: "User actively selected an item from a registered list." }),
  begin_checkout: eventDefinition({ source: "commerce", category: "commerce", requiredCapabilities: ["catalog", "checkout"],
    wiring: { status: "wired", locations: ["src/lib/analytics/producers/commerce/producer.ts"], limitations: ["native_commerce_only", "browser_attribution"] }, required: ITEM_FIELDS, optional: ["value"], recommended: true, fact: "Provider created a usable checkout session; failed creation and replay excluded." }),
  purchase: eventDefinition({ source: "commerce", category: "commerce", requiredCapabilities: ["catalog", "payments"],
    wiring: { status: "wired", locations: ["src/lib/analytics/producers/commerce/selectors.ts"], limitations: ["native_commerce_only", "browser_attribution"] }, required: [...ITEM_FIELDS, "transaction_id"], optional: ["value", "tax", "coupon"], keyEvent: true, recommended: true, fact: "Complete economic transaction has confirmed positive payment; aggregate invoice lines once." }),
  refund: eventDefinition({ source: "commerce", category: "commerce", requiredCapabilities: ["refunds"],
    wiring: { status: "wired", locations: ["src/lib/analytics/producers/commerce/selectors.ts"], limitations: ["native_commerce_only", "browser_attribution"] }, required: ["transaction_id", "currency"], optional: ["items", "value"], recommended: true, fact: "Actual confirmed refund references original purchase transaction; cancellation and dispute excluded." }),
  subscription_status_changed: eventDefinition({ source: "commerce", category: "commerce", requiredCapabilities: ["payments"],
    wiring: { status: "wired", locations: ["src/lib/analytics/producers/commerce/selectors.ts"], limitations: ["native_commerce_only", "browser_attribution"] }, required: ["subscription_status", "item_id"], optional: [], fact: "Actual subscription lifecycle transition; scheduled cancellation is not ended." }),
} as const satisfies Record<AnalyticsEventName, { source: AnalyticsEventSource; required: readonly string[]; optional: readonly string[]; keyEvent: boolean; recommended: boolean; fact: string }>;

export const ANALYTICS_EVENT_NAMES: readonly AnalyticsEventName[] = Object.freeze(Object.keys(ANALYTICS_EVENTS) as AnalyticsEventName[]);
export const ANALYTICS_EVENT_CATEGORIES = Object.freeze([...new Set(ANALYTICS_EVENT_NAMES.map((name) => ANALYTICS_EVENTS[name].category))]);
export const ANALYTICS_EVENT_SOURCES = Object.freeze([...new Set(ANALYTICS_EVENT_NAMES.map((name) => ANALYTICS_EVENTS[name].source))]);
export const ANALYTICS_WIRING_STATUSES = Object.freeze([...new Set(ANALYTICS_EVENT_NAMES.map((name) => ANALYTICS_EVENTS[name].wiring.status))]);
export const ANALYTICS_CUSTOM_DIMENSIONS = Object.freeze([
  "app_locale", "page_type", "method", "cta_id", "placement", "workspace_type", "member_role",
  "search_scope", "result_count_bucket", "subscription_status",
] as const);

export interface AnalyticsEventCoverage {
  status: AnalyticsWiringStatus | "partial" | "operational";
  wiredEvents: readonly AnalyticsEventName[];
  extensionEvents: readonly AnalyticsEventName[];
  requiredCapabilities: readonly AnalyticsCapability[];
  limitations: readonly AnalyticsWiringLimitation[];
}

/** @aiPurpose Derive declared-source coverage without treating runtime configuration as collection evidence. @aiUsage Pass required event names; optional product steps do not block a scenario. */
export function getAnalyticsEventCoverage(eventNames: readonly AnalyticsEventName[]): AnalyticsEventCoverage {
  const events = [...new Set(eventNames)];
  const wiredEvents = events.filter((name) => ANALYTICS_EVENTS[name].wiring.status === "wired");
  const extensionEvents = events.filter((name) => ANALYTICS_EVENTS[name].wiring.status === "product_extension");
  return {
    status: events.length === 0 ? "operational" : extensionEvents.length === 0 ? "wired" : wiredEvents.length === 0 ? "product_extension" : "partial",
    wiredEvents,
    extensionEvents,
    requiredCapabilities: [...new Set(events.flatMap((name) => ANALYTICS_EVENTS[name].requiredCapabilities))],
    limitations: [...new Set(events.flatMap((name) => ANALYTICS_EVENTS[name].wiring.limitations))],
  };
}

/** Reject rather than silently forward unknown fields. Null is a safe no-op for collectors/producers. */
export function createAnalyticsEvent({ name, params, source, policy }: {
  name: string; params: unknown; source: AnalyticsEventSource; policy: AnalyticsPolicy;
}): AnalyticsEvent | null {
  if (!Object.hasOwn(ANALYTICS_EVENTS, name) || !isRecord(params) || !isValidAnalyticsPolicy(policy)) {
    return null;
  }
  const eventName = name as AnalyticsEventName;
  const definition = ANALYTICS_EVENTS[eventName];
  const fields: readonly string[] = [...definition.required, ...definition.optional];
  if (definition.source !== source || !definition.required.every((key) => Object.hasOwn(params, key))
    || Object.keys(params).some((key) => !fields.includes(key))) {
    return null;
  }
  for (const [key, value] of Object.entries(params)) {
    if (!validParameter({ key, value, policy })) {
      return null;
    }
  }
  if (eventName === "page_view" && !policy.pages.some((page) => page.location === params.page_location && page.title === params.page_title && page.type === params.page_type)) {
    return null;
  }
  if ((Object.hasOwn(params, "value") || Object.hasOwn(params, "tax")) && !Object.hasOwn(params, "currency")) {
    return null;
  }
  if (Object.hasOwn(params, "tax") && !Object.hasOwn(params, "value")) {
    return null;
  }
  // The only cast follows complete field, nested item, enum and cross-field validation.
  return structuredClone({ name: eventName, params }) as AnalyticsEvent;
}

export function isValidAnalyticsPolicy(policy: AnalyticsPolicy): boolean {
  return policy !== null && typeof policy === "object"
    && validPolicyLocales(policy.locales) && validPolicyItems(policy.items)
    && validPolicyCurrencies(policy.currencyMinorUnits) && validPolicyPages(policy.pages)
    && (policy.referrerOrigins === undefined || (Array.isArray(policy.referrerOrigins) && policy.referrerOrigins.length <= ANALYTICS_LIMITS.catalog && [...policy.referrerOrigins].every(isSafeOrigin)))
    && (policy.coupons === undefined || (Array.isArray(policy.coupons) && policy.coupons.length <= ANALYTICS_LIMITS.catalog && [...policy.coupons].every(safeCatalogText)));
}

function validPolicyLocales(locales: AnalyticsPolicy["locales"]): boolean {
  return Array.isArray(locales) && locales.length <= ANALYTICS_LIMITS.catalog
    && [...locales].every((locale) => typeof locale === "string" && /^[a-z]{2,3}(?:-[A-Za-z]{2,4})?$/.test(locale));
}

function validPolicyItems(items: AnalyticsPolicy["items"]): boolean {
  return Array.isArray(items) && items.length <= ANALYTICS_LIMITS.catalog
    && [...items].every((item) => isRecord(item))
    && new Set(items.map((item) => item.item_id)).size === items.length
    && items.every((item) => safeCatalogText(item.item_id) && safeCatalogText(item.item_name)
      && (item.item_category === undefined || safeCatalogText(item.item_category)));
}

function validPolicyCurrencies(currencies: AnalyticsPolicy["currencyMinorUnits"]): boolean {
  return isRecord(currencies) && Object.keys(currencies).length <= ANALYTICS_LIMITS.catalog
    && Object.entries(currencies).every(([currency, digits]) => /^[A-Z]{3}$/.test(currency) && Number.isInteger(digits) && digits >= 0 && digits <= 3);
}

function validPolicyPages(pages: AnalyticsPolicy["pages"]): boolean {
  return Array.isArray(pages) && pages.length <= ANALYTICS_LIMITS.pages
    && [...pages].every((page: unknown) => {
      if (!isRecord(page)) {
        return false;
      }
      const { location, title, type } = page;
      return typeof location === "string" && isSafePageLocation(location) && safeCatalogText(title)
        && ANALYTICS_VALUES.page_type.some((pageType) => pageType === type);
    });
}

export function isAnalyticsTransactionId(value: unknown): value is string {
  return typeof value === "string" && value.length <= ANALYTICS_LIMITS.string && TRANSACTION_PATTERN.test(value)
    && !/^(?:user|team|workspace|customer|token|secret|cus|acct|evt)_/i.test(value);
}

export function searchResultCountBucket(count: number) {
  if (!Number.isSafeInteger(count) || count < 0) {
    return null;
  }
  return count === 0 ? "0" : count <= 5 ? "1_5" : count <= 20 ? "6_20" : "21_plus";
}

function validParameter({ key, value, policy }: { key: string; value: unknown; policy: AnalyticsPolicy }): boolean {
  if (Object.hasOwn(ANALYTICS_VALUES, key)) {
    const values: readonly unknown[] = ANALYTICS_VALUES[key as keyof typeof ANALYTICS_VALUES];
    return values.includes(value);
  }
  switch (key) {
    case "app_locale": return typeof value === "string" && policy.locales.includes(value);
    case "currency": return typeof value === "string" && Object.hasOwn(policy.currencyMinorUnits, value);
    case "value":
    case "tax": return validMoney(value);
    case "transaction_id": return isAnalyticsTransactionId(value);
    case "coupon": return typeof value === "string" && (policy.coupons?.includes(value) ?? false);
    case "item_id": return policy.items.some((item) => item.item_id === value);
    case "page_location": return policy.pages.some((page) => page.location === value);
    case "page_title": return policy.pages.some((page) => page.title === value);
    case "page_referrer": return validReferrer({ value, policy });
    case "items": return validItems({ value, policy });
    default: return false;
  }
}

function validReferrer({ value, policy }: { value: unknown; policy: AnalyticsPolicy }): boolean {
  return typeof value === "string" && (policy.pages.some((page) => page.location === value) || (policy.referrerOrigins?.includes(value) ?? false));
}

function validItems({ value, policy }: { value: unknown; policy: AnalyticsPolicy }): boolean {
  return Array.isArray(value) && value.length > 0 && value.length <= ANALYTICS_LIMITS.items && [...value].every((item: unknown) => validItem({ item, policy }));
}

function validItem({ item, policy }: { item: unknown; policy: AnalyticsPolicy }): boolean {
  if (!isRecord(item) || Object.keys(item).some((key) => !["item_id", "item_name", "item_category", "price", "quantity"].includes(key))) {
    return false;
  }
  const definition = policy.items.find((candidate) => candidate.item_id === item.item_id);
  return definition !== undefined && item.item_name === definition.item_name
    && (item.item_category === undefined || item.item_category === definition.item_category)
    && (item.price === undefined || validMoney(item.price))
    && (item.quantity === undefined || (typeof item.quantity === "number" && Number.isSafeInteger(item.quantity) && item.quantity > 0 && item.quantity <= ANALYTICS_LIMITS.quantity));
}

function validMoney(value: unknown): boolean {
  return typeof value === "number" && Number.isFinite(value) && value >= 0 && value <= ANALYTICS_LIMITS.money;
}

function safeCatalogText(value: unknown): value is string {
  return typeof value === "string" && value.trim() === value && value.length > 0 && value.length <= ANALYTICS_LIMITS.string && !UNSAFE_TEXT.test(value);
}

function isSafePageLocation(value: string): boolean {
  if (typeof value !== "string" || value.length > ANALYTICS_LIMITS.url || /[?%#@\\\u0000-\u0020\u007f]/.test(value)) {
    return false;
  }
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password && !url.search && !url.hash;
  } catch {
    return false;
  }
}

function isSafeOrigin(value: string): boolean {
  if (!isSafePageLocation(value)) {
    return false;
  }
  return new URL(value).origin === value;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value) && (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null);
}
