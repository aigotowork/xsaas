export const ANALYTICS_LIMITS = {
  string: 100,
  url: 512,
  items: 200,
  quantity: 1_000_000,
  money: 1_000_000_000_000,
  catalog: 200,
  pages: 500,
  contextAgeMs: 24 * 60 * 60 * 1000,
  sessionAssociationAgeMs: 5 * 60 * 1000,
  eventAgeMs: 72 * 60 * 60 * 1000,
  clientId: 128,
} as const;

export const ANALYTICS_VALUES = {
  method: ["password", "google", "github", "oidc", "passkey", "magic_link", "invite"],
  page_type: ["marketing", "pricing", "docs", "blog", "auth", "dashboard", "settings"],
  cta_id: ["sign_up", "login", "view_pricing", "start_checkout", "contact_sales", "open_docs", "create_workspace", "invite_member"],
  placement: ["header", "hero", "pricing", "footer", "empty_state", "docs", "dashboard"],
  workspace_type: ["personal", "shared"],
  member_role: ["owner", "admin", "member"],
  search_scope: ["docs", "catalog"],
  result_count_bucket: ["0", "1_5", "6_20", "21_plus"],
  subscription_status: ["trialing", "active", "past_due", "unpaid", "paused", "canceled", "ended", "incomplete", "incomplete_expired"],
  item_list_id: ["pricing", "addons", "catalog"],
} as const;

export type AnalyticsValue<K extends keyof typeof ANALYTICS_VALUES> = (typeof ANALYTICS_VALUES)[K][number];
export type AnalyticsEventSource = "browser" | "auth" | "workspace" | "commerce";
export type AnalyticsSourceSurface = "web" | "rest" | "mcp" | "provider" | "system";
export type AnalyticsConsent = "unknown" | "denied" | "granted";

export interface AnalyticsItem {
  item_id: string;
  item_name: string;
  item_category?: string;
  price?: number;
  quantity?: number;
}

interface LocaleParameters {
  app_locale?: string;
}

interface ItemParameters extends LocaleParameters {
  currency: string;
  items: readonly AnalyticsItem[];
}

interface CheckoutParameters extends ItemParameters {
  value?: number;
}

interface TransactionParameters extends CheckoutParameters {
  transaction_id: string;
  tax?: number;
  coupon?: string;
}

interface AnalyticsEventParameters {
  page_view: LocaleParameters & { page_location: string; page_title: string; page_type: AnalyticsValue<"page_type">; page_referrer?: string };
  cta_click: LocaleParameters & { cta_id: AnalyticsValue<"cta_id">; placement: AnalyticsValue<"placement"> };
  // GA's recommended search requires search_term; this privacy-preserving signal is custom.
  site_search: LocaleParameters & { search_scope: AnalyticsValue<"search_scope">; result_count_bucket: AnalyticsValue<"result_count_bucket"> };
  sign_up: LocaleParameters & { method: AnalyticsValue<"method"> };
  login: LocaleParameters & { method: AnalyticsValue<"method"> };
  email_verified: LocaleParameters & { method?: AnalyticsValue<"method"> };
  workspace_created: LocaleParameters & { workspace_type: AnalyticsValue<"workspace_type"> };
  invite_sent: LocaleParameters & { workspace_type: AnalyticsValue<"workspace_type">; member_role?: AnalyticsValue<"member_role"> };
  invite_accepted: AnalyticsEventParameters["invite_sent"];
  view_item_list: ItemParameters & { item_list_id: AnalyticsValue<"item_list_id"> };
  view_item: ItemParameters;
  select_item: ItemParameters & { item_list_id: AnalyticsValue<"item_list_id"> };
  begin_checkout: CheckoutParameters;
  purchase: TransactionParameters;
  refund: LocaleParameters & { transaction_id: string; currency: string; value?: number; items?: readonly AnalyticsItem[] };
  subscription_status_changed: LocaleParameters & { subscription_status: AnalyticsValue<"subscription_status">; item_id: string };
}

export type AnalyticsEventName = keyof AnalyticsEventParameters;
export type AnalyticsEvent<N extends AnalyticsEventName = AnalyticsEventName> = {
  [K in N]: { name: K; params: AnalyticsEventParameters[K] }
}[N];

/** Trusted static definitions, never values copied from a request, DOM text or a tenant's content. */
export interface AnalyticsPolicy {
  locales: readonly string[];
  items: readonly Pick<AnalyticsItem, "item_id" | "item_name" | "item_category">[];
  currencyMinorUnits: Readonly<Record<string, number>>;
  pages: readonly { location: string; title: string; type: AnalyticsValue<"page_type"> }[];
  referrerOrigins?: readonly string[];
  coupons?: readonly string[];
}

/** Metadata stays outside event parameters. IDs come only from the consented tag's public get API. */
export interface AnalyticsBrowserContext {
  clientId: string;
  sessionId?: string;
  capturedAt: number;
  expiresAt: number;
  consentRevision: string;
}

export interface AnalyticsEligibilityInput {
  enabled: boolean;
  consent: AnalyticsConsent;
  sourceSurface: AnalyticsSourceSurface;
  occurredAt: number;
  now: number;
  context?: AnalyticsBrowserContext | null;
  currentConsentRevision: string;
}

export type AnalyticsEligibility =
  | { eligible: true }
  | { eligible: false; reason: "disabled" | "consent_required" | "unsupported_surface" | "invalid_time" | "expired_event" | "no_browser_context" | "invalid_browser_context" | "expired_context" | "consent_changed" };

/** The producer pins this once, before projection; later webhooks must reuse the same identity. */
export interface AnalyticsTransaction {
  namespace: string;
  kind: "invoice" | "payment_intent" | "charge" | "checkout";
  id: string;
}

export interface AnalyticsCommerceLine {
  lineKey: string;
  itemId: string;
  quantity: number;
  netAmountMinor?: number;
}
