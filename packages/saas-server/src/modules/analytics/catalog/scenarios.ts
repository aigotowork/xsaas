/** @aiPurpose Own analysis recipes and derive declared-step coverage from the single event registry. */
import { type AnalyticsEventName } from "../contracts";
import { ANALYTICS_CUSTOM_DIMENSIONS, ANALYTICS_EVENT_NAMES, getAnalyticsEventCoverage, type AnalyticsCapability, type AnalyticsEventCoverage } from "./events";

const REPORT_ENDPOINT = "https://analyticsdata.googleapis.com/v1beta/properties/{PROPERTY_ID}:runReport";
const REPORT_LIMIT = "100";
const OBSERVATION_LIMIT = "GA observes consented browser identities only; blocking, processing delay, thresholds and missing attribution affect results. A valid consent context does not prove a fresh GA session; delayed server facts may lack session-channel attribution.";
const REPORT_LIMITATION = "Check dimensions/metrics with Data API checkCompatibility and metadata; inspect thresholding, sampling and rowCount, then paginate if needed. runReport counts do not prove event order.";

type AnalyticsDimension = "eventName" | "date" | "yearWeek" | "yearMonth" | "sessionDefaultChannelGroup" | "sessionSourceMedium" | "itemId" | "itemName" | "itemListId" | `customEvent:${typeof ANALYTICS_CUSTOM_DIMENSIONS[number]}`;
type AnalyticsMetric = "eventCount" | "totalUsers" | "activeUsers" | "sessions" | "ecommercePurchases" | "grossPurchaseRevenue" | "itemsViewed" | "itemsViewedInList" | "itemsClickedInList" | "itemsCheckedOut" | "itemsPurchased" | "itemRevenue" | "refundAmount" | "itemRefundAmount";

interface AnalyticsReportRequest {
  dateRanges: readonly { startDate: string; endDate: "yesterday" }[];
  dimensions: readonly { name: AnalyticsDimension }[];
  metrics: readonly { name: AnalyticsMetric }[];
  dimensionFilter: {
    filter: { fieldName: "eventName" } & (
      | { stringFilter: { matchType: "EXACT"; value: AnalyticsEventName; caseSensitive: true } }
      | { inListFilter: { values: readonly AnalyticsEventName[]; caseSensitive: true } }
    );
  };
  orderBys: readonly { dimension: { dimensionName: AnalyticsDimension }; desc: boolean }[];
  limit: string;
  offset: string;
  keepEmptyRows: false;
}

export interface AnalyticsQueryRecipe {
  id: string;
  question: string;
  grain: "events" | "users" | "transactions" | "items";
  endpoint: typeof REPORT_ENDPOINT;
  method: "POST";
  apiVersion: "v1beta";
  request: AnalyticsReportRequest;
  customDefinitions: readonly string[];
  limitations: readonly string[];
}

interface AnalyticsScenarioDefinition {
  id: string;
  title: string;
  question: string;
  category: "acquisition" | "account" | "collaboration" | "commerce" | "content" | "operations";
  requiredCapabilities: readonly AnalyticsCapability[];
  eventSequence: readonly (AnalyticsEventName | "session_start")[];
  optionalEvents?: readonly AnalyticsEventName[];
  unit: "users" | "events" | "transactions" | "items";
  denominator: string;
  dateWindow: { lookbackDays: 7 | 28 | 30; end: "yesterday"; propertyTimezone: true; stepWithinDays?: number };
  explore: { technique: "funnel" | "free_form" | "none"; steps: readonly string[]; dimensions: readonly AnalyticsDimension[]; metrics: readonly AnalyticsMetric[] };
  queries: readonly AnalyticsQueryRecipe[];
  limits: readonly string[];
  fallback: { system: "D1" | "D1/Stripe" | "audit/tracing/mail"; question: string };
  propertyAction: { resourceKind: "analytics"; action: "reports"; scope: "property"; directExploreLink: false } | null;
}

/** IDs also key locale catalog messages; Admin translates copy and consumes these same recipes. */
const SCENARIOS = [
  scenario({
    id: "acquisition", title: "Acquisition to explicit workspace adoption", category: "acquisition",
    question: "Which session channels bring signups, verification and explicit workspace adoption?",
    requiredCapabilities: ["accounts", "email_verification", "workspaces"],
    eventSequence: ["session_start", "sign_up", "email_verified", "workspace_created"], unit: "users",
    denominator: "Consented browser users entering session_start in the same closed funnel and observation window; not all account rows.",
    dateWindow: { lookbackDays: 30, end: "yesterday", propertyTimezone: true, stepWithinDays: 30 },
    explore: {
      technique: "funnel", dimensions: ["sessionDefaultChannelGroup", "customEvent:app_locale"], metrics: ["activeUsers"],
      steps: ["Explore → Funnel exploration; closed user funnel, selected report dates are the last 30 complete days.", "Add session_start → sign_up → email_verified → workspace_created; allow intervening events and set Within 30 days after the previous step on each transition.", "Within is per step, not a total 30-day activation deadline from entry. Selected dates truncate visible follow-up; use D1 for an exact entry-cohort deadline.", "Break down by session channel or sessionSourceMedium, not first-user acquisition scope.", "Append a product-owned first-value event only after its durable success contract exists."],
    },
    queries: [report({ id: "signup_channels", question: "Which session channels produced observed signup events and users?", events: ["sign_up"], dimensions: ["sessionDefaultChannelGroup"], metrics: ["eventCount", "totalUsers"], days: 30, grain: "users" })],
    limits: ["The query is a signup breakdown, not ordered activation conversion. Workspace creation is adoption, not a generic first-value event. Automatic personal-workspace bootstrap is excluded; personal-only products must replace that step with their own durable first-value event.", "Explore Within applies after the previous step; report dates truncate follow-up rather than give an entry cohort equal observation time. Exact 30-day activation cohorts and P50/P95 timing require D1."],
    fallback: { system: "D1", question: "Full signup cohort joined to verification, explicit workspace creation and the product's first-value fact within the same 30-day window." },
  }),
  scenario({
    id: "authentication", title: "Registration and login methods", category: "account",
    question: "Which enabled authentication methods do users choose?", requiredCapabilities: ["accounts"],
    eventSequence: ["sign_up", "login"], unit: "events", denominator: "Each event's observed users separately; repeated login events are not new accounts.",
    dateWindow: defaultWindow(),
    explore: { technique: "free_form", dimensions: ["eventName", "customEvent:method"], metrics: ["eventCount", "totalUsers"], steps: ["Explore → Free form; use method rows and separate exact sign_up and login filters.", "Compare event counts with users; use the acquisition funnel for subsequent activation."] },
    queries: [
      report({ id: "signup_methods", question: "Which methods create new accounts?", events: ["sign_up"], dimensions: ["customEvent:method"], metrics: ["eventCount", "totalUsers"], grain: "events" }),
      report({ id: "login_methods", question: "Which methods authenticate returning users?", events: ["login"], dimensions: ["customEvent:method"], metrics: ["eventCount", "totalUsers"], grain: "events" }),
    ],
    limits: ["A user's repeated logins can exceed user counts. Existing OAuth accounts and linking do not count as sign_up."],
    fallback: { system: "D1", question: "Authoritative new accounts and durable authentication facts, where retained; never infer login from session hydration." },
  }),
  scenario({
    id: "collaboration", title: "Workspace and invitation adoption", category: "collaboration",
    question: "Are people explicitly creating workspaces, inviting collaborators and accepting invitations?",
    requiredCapabilities: ["workspaces", "invitations"], eventSequence: ["workspace_created", "invite_sent", "invite_accepted"], unit: "events",
    denominator: "Observed event counts and distinct browser users per event; invite_accepted / invite_sent is not a linked invitation acceptance rate.", dateWindow: defaultWindow(),
    explore: { technique: "free_form", dimensions: ["eventName", "customEvent:workspace_type", "customEvent:member_role"], metrics: ["eventCount", "totalUsers"], steps: ["Explore → Free form; rows eventName with exact workspace_created, invite_sent and invite_accepted filters.", "Break down by workspace_type; member_role exists only on invitation events.", "Do not build a same-user sent → accepted funnel: sender and recipient are different people."] },
    queries: [report({ id: "workspace_adoption", question: "How much observed collaboration activity occurred?", events: ["workspace_created", "invite_sent", "invite_accepted"], dimensions: ["eventName", "customEvent:workspace_type"], metrics: ["eventCount", "totalUsers"], grain: "events" })],
    limits: ["No workspace/invitation IDs enter GA. It cannot join sender and recipient or calculate tenant adoption or exact acceptance."],
    fallback: { system: "D1", question: "Invitations created in a fixed cohort window joined by invitation identity to memberships accepted within 7 days; denominator includes pending/expired invitations." },
  }),
  scenario({
    id: "catalog_browsing", title: "Plan and item browsing", category: "commerce",
    question: "Which purchasable plans and add-ons are seen, selected and inspected?", requiredCapabilities: ["catalog"],
    eventSequence: ["view_item_list", "select_item", "view_item"], unit: "items",
    denominator: "Item-list exposures for list selection; detail item views are a separate population. Repeated exposure is not a unique shopper.", dateWindow: defaultWindow(),
    explore: { technique: "free_form", dimensions: ["itemListId", "itemId", "itemName"], metrics: ["itemsViewedInList", "itemsClickedInList", "itemsViewed"], steps: ["Explore → Free form; compare list views and list selections using the same list/item and date filters.", "Use a separate itemId report for detail views; do not call a price-grid exposure view_item.", "If detail follows selection, configure a funnel in that actual order; some products have no detail or selection step."] },
    queries: [
      report({ id: "list_exposure", question: "Which lists and items were actually shown?", events: ["view_item_list"], dimensions: ["itemListId", "itemId"], metrics: ["itemsViewedInList"], grain: "items" }),
      report({ id: "list_selection", question: "Which listed items were actively selected?", events: ["select_item"], dimensions: ["itemListId", "itemId"], metrics: ["itemsClickedInList"], grain: "items" }),
      report({ id: "item_details", question: "Which item details were viewed?", events: ["view_item"], dimensions: ["itemId", "itemName"], metrics: ["itemsViewed"], grain: "items" }),
    ],
    limits: ["Divide selections by list exposures only after matching window/list/item filters; this is an exposure ratio, not user conversion.", "Catalog must use stable public IDs and names; no Stripe Price IDs or private product descriptions."],
    fallback: { system: "D1/Stripe", question: "Released sale selections and verified provider prices define availability; neither system records browsing unless a separate consented source exists." },
  }),
  scenario({
    id: "checkout_funnel", title: "Item detail to confirmed payment", category: "commerce",
    question: "Where do observed shoppers drop between detail, usable checkout and confirmed payment?", requiredCapabilities: ["catalog", "checkout", "payments"],
    eventSequence: ["view_item", "begin_checkout", "purchase"], optionalEvents: ["select_item"], unit: "users",
    denominator: "Consented browser users entering view_item in a closed ordered funnel; purchase users divided by entrants, not purchases divided by checkout events.",
    dateWindow: { lookbackDays: 28, end: "yesterday", propertyTimezone: true, stepWithinDays: 7 },
    explore: { technique: "funnel", dimensions: ["sessionDefaultChannelGroup", "customEvent:app_locale"], metrics: ["activeUsers"], steps: ["Explore → Funnel exploration; closed view_item → begin_checkout → purchase, selected dates last 28 complete days, intervening events allowed.", "Set Within 7 days after the previous step on each transition. This permits up to 14 days across two transitions; it is not a total 7-day conversion deadline.", "Add select_item only where real product navigation places it; each added transition has its own Within interval.", "Use supported event/user breakdowns. Item-scoped metrics belong in the separate item report; check compatibility before item conditions.", "begin_checkout means provider session created; purchase requires confirmed positive payment with the same consented attribution context."] },
    queries: [report({ id: "checkout_step_activity", question: "Which funnel steps have observed activity? (not conversion)", events: ["view_item", "begin_checkout", "purchase"], dimensions: ["eventName"], metrics: ["eventCount", "totalUsers"], grain: "events" })],
    limits: ["runReport cannot enforce order, elapsed time, closed-funnel membership or same-item joins. Event-count ratios are not funnel conversion.", "Explore Within limits each transition. Selected dates truncate follow-up; an exact total 7-day entry-to-purchase cohort requires D1 or a separately verified API query.", "Missing consent/client identity, expired attribution or payment after the window creates gaps. runFunnelReport uses a separate v1alpha contract and is not generated here."],
    fallback: { system: "D1/Stripe", question: "Durable checkout attempts joined to canonical confirmed economic transactions within 7 days; reconcile all provider payments, including those unobservable in GA." },
  }),
  scenario({
    id: "purchase_trend", title: "Confirmed purchase trend", category: "commerce",
    question: "How do observed transaction counts and gross merchandise revenue change over time?", requiredCapabilities: ["payments"], eventSequence: ["purchase"], unit: "transactions",
    denominator: "Confirmed positive economic transactions, once per canonical transaction_id; one invoice with several items is one purchase.", dateWindow: defaultWindow(),
    explore: { technique: "free_form", dimensions: ["date", "sessionDefaultChannelGroup"], metrics: ["ecommercePurchases", "grossPurchaseRevenue"], steps: ["Explore → Free form; rows date (or yearWeek/yearMonth), exact eventName = purchase.", "Use ecommercePurchases for transactions and grossPurchaseRevenue for gross observed revenue; avoid item dimensions in this transaction report.", "Compare equal complete periods in Property timezone, request an explicit reporting currency when operating across currencies."] },
    queries: [report({ id: "daily_purchases", question: "What is the daily observed confirmed purchase trend?", events: ["purchase"], dimensions: ["date"], metrics: ["ecommercePurchases", "grossPurchaseRevenue"], grain: "transactions" })],
    limits: ["Missing reliable value is omitted, never replaced by list price. Report currency conversion is GA's reporting policy, not provider settlement.", "Do not sum transaction counts across item rows or treat gross revenue as MRR/net revenue. Renewals outside consent context remain only in billing."],
    fallback: { system: "D1/Stripe", question: "All canonical confirmed payments grouped by original occurrence date and currency; aggregate invoice lines once and reconcile provider settlement." },
  }),
  scenario({
    id: "item_purchase_mix", title: "Purchased item mix", category: "commerce",
    question: "Which catalog items and quantities contribute observed sales?", requiredCapabilities: ["catalog", "payments"], eventSequence: ["purchase"], unit: "items",
    denominator: "Purchased item units in the same window, not invoice count or distinct customers.", dateWindow: defaultWindow(),
    explore: { technique: "free_form", dimensions: ["itemId", "itemName"], metrics: ["itemsPurchased", "itemRevenue"], steps: ["Reports → Monetization → Ecommerce purchases, or Explore → Free form.", "Rows itemId/itemName; exact purchase filter; metrics itemsPurchased and itemRevenue.", "Compute mix as an item's units divided by all observed item units with the same filters; do not use user metrics as an item denominator."] },
    queries: [report({ id: "purchased_items", question: "Which items make up observed purchases?", events: ["purchase"], dimensions: ["itemId", "itemName"], metrics: ["itemsPurchased", "itemRevenue"], grain: "items" })],
    limits: ["Item revenue requires reliable discounted unit prices. Fractional minor-unit allocation may omit item price while transaction value remains reliable.", "No arbitrary item ID filter is copied from tenant data; use only the published safe catalog."],
    fallback: { system: "D1/Stripe", question: "Canonical paid invoice lines joined to pinned catalog revisions, discounted net line amounts and actual quantities." },
  }),
  scenario({
    id: "refund_trend", title: "Confirmed refunds", category: "commerce",
    question: "How do actual observed refund amounts and affected items change?", requiredCapabilities: ["refunds"], eventSequence: ["refund"], unit: "events",
    denominator: "Confirmed refund facts during the report window; several partial refunds may reference one original purchase.", dateWindow: defaultWindow(),
    explore: { technique: "free_form", dimensions: ["date"], metrics: ["eventCount", "refundAmount"], steps: ["Explore → Free form; exact eventName = refund, date rows and eventCount/refundAmount metrics.", "Use a separate itemId/itemRefundAmount report only when refund item allocation is reliable.", "A refund in this window may refer to a purchase in an earlier window; do not divide by this window's purchases to claim a cohort refund rate."] },
    queries: [
      report({ id: "daily_refunds", question: "When were actual refunds observed?", events: ["refund"], dimensions: ["date"], metrics: ["eventCount", "refundAmount"], grain: "events" }),
      report({ id: "refunded_items", question: "Which reliably allocated items were refunded?", events: ["refund"], dimensions: ["itemId"], metrics: ["itemRefundAmount"], grain: "items" }),
    ],
    limits: ["Refund transaction_id equals original purchase identity; deduplication uses each refund fact, not transaction_id alone.", "Cancellation, chargeback/dispute and entitlement reversal are not refund. GA provides no general exactly-once refund guarantee."],
    fallback: { system: "D1/Stripe", question: "Confirmed refund facts joined to original canonical payments and purchase cohorts; calculate partial/full refund rates, currency-specific net revenue and reconciliation." },
  }),
  scenario({
    id: "subscription_lifecycle", title: "Subscription lifecycle signals", category: "commerce",
    question: "Which actual subscription state transitions were observed?", requiredCapabilities: ["payments"], eventSequence: ["subscription_status_changed"], unit: "events",
    denominator: "Observed effective state transitions, not active subscriptions or recurring revenue.", dateWindow: defaultWindow(),
    explore: { technique: "free_form", dimensions: ["customEvent:subscription_status"], metrics: ["eventCount", "totalUsers"], steps: ["Explore → Free form; exact subscription_status_changed filter, rows subscription_status.", "Interpret canceled/ended only at their effective domain transition; a scheduled cancellation is not ended."] },
    queries: [report({ id: "subscription_states", question: "What actual subscription transitions were observed?", events: ["subscription_status_changed"], dimensions: ["customEvent:subscription_status"], metrics: ["eventCount", "totalUsers"], grain: "events" })],
    limits: ["Snapshot reads are not transitions. Status does not imply payment, churn denominator or MRR; no subscription identity enters GA."],
    fallback: { system: "D1/Stripe", question: "Subscription lifecycle histories with effective timestamps and active-at-window-start population for actual churn/MRR." },
  }),
  scenario({
    id: "content_actions", title: "Content and product actions", category: "content",
    question: "Which public content types and registered actions do observed visitors use?", requiredCapabilities: [], eventSequence: ["page_view", "cta_click", "sign_up"], unit: "events",
    denominator: "Observed page visits and CTA activations separately; without a CTA impression event, clicks/page views is not a button CTR.", dateWindow: defaultWindow(),
    explore: { technique: "free_form", dimensions: ["customEvent:page_type", "customEvent:app_locale", "customEvent:cta_id", "customEvent:placement"], metrics: ["eventCount", "totalUsers"], steps: ["Explore → Free form; separate page_view and cta_click exact-filter reports.", "Use page_type/app_locale for views, cta_id/placement for actions.", "For content-to-signup sequence, create a closed page_view → cta_click → sign_up user funnel with an exact registered cta_id condition and fixed observation window."] },
    queries: [
      report({ id: "content_types", question: "Which safe page types were visited?", events: ["page_view"], dimensions: ["customEvent:page_type", "customEvent:app_locale"], metrics: ["eventCount", "totalUsers"], grain: "events" }),
      report({ id: "cta_placements", question: "Which registered actions and placements were activated?", events: ["cta_click"], dimensions: ["customEvent:cta_id", "customEvent:placement"], metrics: ["eventCount", "totalUsers"], grain: "events" }),
    ],
    limits: ["Private pages use safe templates and fixed titles; no raw query, object identifier, DOM text or tenant title.", "CTA activation expresses intent, not successful signup/payment. Views and clicks have different exposure populations."],
    fallback: { system: "D1", question: "Persisted signup or contact outcomes for all users; historical browsing and impressions cannot be reconstructed from business rows." },
  }),
  scenario({
    id: "site_search", title: "Search use and result coverage", category: "content",
    question: "How often does a submitted search produce no results?", requiredCapabilities: ["search"], eventSequence: ["site_search"], unit: "events",
    denominator: "Completed submitted searches in the same search_scope and window; zero-result events divided by all such events.", dateWindow: defaultWindow(),
    explore: { technique: "free_form", dimensions: ["customEvent:search_scope", "customEvent:result_count_bucket"], metrics: ["eventCount", "totalUsers"], steps: ["Explore → Free form; exact site_search filter, search_scope and result_count_bucket rows.", "Compute bucket 0 eventCount / all bucket eventCount within the same scope/window; never sum distinct users across buckets."] },
    queries: [report({ id: "search_coverage", question: "How many completed searches return results in each scope?", events: ["site_search"], dimensions: ["customEvent:search_scope", "customEvent:result_count_bucket"], metrics: ["eventCount", "totalUsers"], grain: "events" })],
    limits: ["No search_term, autocomplete, keystrokes or raw query. This custom event deliberately avoids GA's recommended search and automatic site-search collection."],
    fallback: { system: "D1", question: "Approved aggregate search-service counts if retained; raw queries are not required and cannot be recovered from GA." },
  }),
  {
    id: "machine_operations", title: "API, MCP and mail operations", question: "Which machine operations or mail delivery outcomes changed?", category: "operations", requiredCapabilities: [], eventSequence: [], unit: "events",
    denominator: "API calls, tool operations and mail delivery facts in their own systems; never browser sessions.", dateWindow: defaultWindow(),
    explore: { technique: "none", dimensions: [], metrics: [], steps: ["Use API usage, audit/tracing and mail task/delivery state; this is not a GA report."] },
    queries: [], limits: ["Machine clients and recipients do not share the GA consent/browser population. Mail opens do not prove deliberate interaction."],
    fallback: { system: "audit/tracing/mail", question: "Calls, operation outcomes, costs and confirmed mail delivery from the owning domain; account for tracing sampling." }, propertyAction: null,
  },
] as const satisfies readonly AnalyticsScenarioDefinition[];

export const ANALYTICS_SCENARIOS: readonly AnalyticsScenario[] = SCENARIOS;
type AnalyticsScenarioId = typeof SCENARIOS[number]["id"];

export interface AnalyticsScenario extends AnalyticsScenarioDefinition {
  id: AnalyticsScenarioId;
}

export interface AnalyticsScenarioCoverage extends AnalyticsEventCoverage {
  automaticEvents: readonly "session_start"[];
}

export function getAnalyticsScenario(id: string): AnalyticsScenario | null {
  return ANALYTICS_SCENARIOS.find((entry) => entry.id === id) ?? null;
}

/** @aiPurpose Expose missing required producers separately from tag-owned automatic events. @aiUsage Coverage describes declared steps, not complete product activation or observed GA data. */
export function getAnalyticsScenarioCoverage(scenario: AnalyticsScenario): AnalyticsScenarioCoverage {
  const eventNames = ANALYTICS_EVENT_NAMES.filter((name) => scenario.eventSequence.some((event) => event === name));
  const coverage = getAnalyticsEventCoverage(eventNames);
  return {
    ...coverage,
    requiredCapabilities: [...new Set([...scenario.requiredCapabilities, ...coverage.requiredCapabilities])],
    automaticEvents: scenario.eventSequence.filter((name) => name === "session_start"),
  };
}

/** @aiPurpose Identify missing producers for exactly the events used by a native query filter. @aiUsage A wired subset query does not make the entire scenario wired. */
export function getAnalyticsQueryCoverage(recipe: AnalyticsQueryRecipe): AnalyticsEventCoverage {
  const filter = recipe.request.dimensionFilter.filter;
  return getAnalyticsEventCoverage("stringFilter" in filter ? [filter.stringFilter.value] : filter.inListFilter.values);
}

function scenario<const T extends Omit<AnalyticsScenarioDefinition, "propertyAction">>(entry: T): T & { propertyAction: NonNullable<AnalyticsScenarioDefinition["propertyAction"]> } {
  return { ...entry, limits: [OBSERVATION_LIMIT, ...entry.limits], propertyAction: { resourceKind: "analytics", action: "reports", scope: "property", directExploreLink: false } };
}

function defaultWindow() {
  return { lookbackDays: 28, end: "yesterday", propertyTimezone: true } as const;
}

function report({ id, question, events, dimensions, metrics, grain, days = 28 }: {
  id: string; question: string; events: readonly AnalyticsEventName[]; dimensions: readonly AnalyticsDimension[]; metrics: readonly AnalyticsMetric[]; grain: AnalyticsQueryRecipe["grain"]; days?: number;
}): AnalyticsQueryRecipe {
  return {
    id, question, grain, endpoint: REPORT_ENDPOINT, method: "POST", apiVersion: "v1beta",
    request: {
      dateRanges: [{ startDate: `${days}daysAgo`, endDate: "yesterday" }], dimensions: dimensions.map((name) => ({ name })), metrics: metrics.map((name) => ({ name })),
      dimensionFilter: { filter: { fieldName: "eventName", ...(events.length === 1 ? { stringFilter: { matchType: "EXACT" as const, value: events[0], caseSensitive: true as const } } : { inListFilter: { values: events, caseSensitive: true as const } }) } },
      orderBys: dimensions.length > 0 ? [{ dimension: { dimensionName: dimensions[0] }, desc: false }] : [],
      limit: REPORT_LIMIT, offset: "0", keepEmptyRows: false,
    },
    customDefinitions: dimensions.filter((dimension) => dimension.startsWith("customEvent:")),
    limitations: [OBSERVATION_LIMIT, REPORT_LIMITATION, "Property ID is not Measurement ID. Requires OAuth and Property read access; no token or API secret belongs in this recipe. Custom definitions are event-scoped and not retroactive."],
  };
}
