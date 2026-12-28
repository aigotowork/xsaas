import { describe, expect, it } from "vitest";

import { ANALYTICS_LIMITS, type AnalyticsEventName } from "../contracts";
import { ANALYTICS_EVENTS, createAnalyticsEvent, getAnalyticsEventCoverage, isValidAnalyticsPolicy, searchResultCountBucket } from "./events";
import { policyFixture } from "./fixtures";

const ITEM = { item_id: "starter-monthly", item_name: "Starter monthly", item_category: "subscription", price: 20, quantity: 1 };
const EXAMPLES = {
  page_view: { page_location: "https://example.test/pricing", page_title: "Pricing", page_type: "pricing", page_referrer: "https://search.example" },
  cta_click: { cta_id: "sign_up", placement: "hero" },
  site_search: { search_scope: "docs", result_count_bucket: "0" },
  sign_up: { method: "password" }, login: { method: "google" }, email_verified: {},
  workspace_created: { workspace_type: "shared" }, invite_sent: { workspace_type: "shared", member_role: "admin" }, invite_accepted: { workspace_type: "shared", member_role: "member" },
  view_item_list: { currency: "USD", items: [ITEM], item_list_id: "pricing" },
  view_item: { currency: "USD", items: [ITEM] }, select_item: { currency: "USD", items: [ITEM], item_list_id: "pricing" },
  begin_checkout: { currency: "USD", items: [ITEM], value: 20 },
  purchase: { currency: "USD", items: [ITEM], transaction_id: "store_live:invoice:in_001", value: 20, tax: 2, coupon: "launch" },
  refund: { currency: "USD", transaction_id: "store_live:invoice:in_001", value: 10 },
  subscription_status_changed: { subscription_status: "active", item_id: "starter-monthly" },
} satisfies Record<AnalyticsEventName, Record<string, unknown>>;

function makeEvent({ name, params }: { name: AnalyticsEventName; params: unknown }) {
  return createAnalyticsEvent({ name, params, source: ANALYTICS_EVENTS[name].source, policy: policyFixture() });
}

describe("analytics event allowlists", () => {
  it.each(Object.entries(EXAMPLES))("accepts only the documented %s payload", (name, params) => {
    expect(makeEvent({ name: name as AnalyticsEventName, params: { ...params, app_locale: "en" } })).toEqual({ name, params: { ...params, app_locale: "en" } });
  });

  it.each(["email", "user_id", "workspace_id", "team_id", "customer_id", "token", "search_term", "metadata", "properties", "source_surface", "client_id", "session_id", "url", "description"])("rejects unknown/private %s instead of forwarding it", (field) => {
    for (const [name, params] of Object.entries(EXAMPLES)) {
      expect(makeEvent({ name: name as AnalyticsEventName, params: { ...params, [field]: "private@example.test" } })).toBeNull();
    }
  });

  it("refuses unknown events, owners, absent required fields and malformed objects", () => {
    for (const name of ["search", "view_search_results", "__proto__", "constructor", "payment_paid"]) {
      expect(createAnalyticsEvent({ name, params: {}, source: "browser", policy: policyFixture() })).toBeNull();
    }
    expect(createAnalyticsEvent({ name: "purchase", params: EXAMPLES.purchase, source: "browser", policy: policyFixture() })).toBeNull();
    for (const params of [null, [], "hello", { method: undefined }, { method: "custom" }, { method: "password", app_locale: "private@example.test" }]) {
      expect(makeEvent({ name: "sign_up", params })).toBeNull();
    }
  });

  it.each(["github", "oidc"])("allows the native %s method without provider identifiers", (method) => {
    expect(makeEvent({ name: "sign_up", params: { method } })).toEqual({ name: "sign_up", params: { method } });
    expect(makeEvent({ name: "login", params: { method } })).toEqual({ name: "login", params: { method } });
    expect(makeEvent({ name: "login", params: { method: "private-tenant-provider" } })).toBeNull();
  });

  it.each(["private@example.test", "https://example.test/?token=secret", "team_private", "Free form text", "x".repeat(101)])("refuses dynamic values outside trusted catalog: %s", (value) => {
    expect(makeEvent({ name: "cta_click", params: { cta_id: value, placement: "hero" } })).toBeNull();
    expect(makeEvent({ name: "view_item", params: { currency: "USD", items: [{ ...ITEM, item_name: value }] } })).toBeNull();
    expect(makeEvent({ name: "subscription_status_changed", params: { subscription_status: "active", item_id: value } })).toBeNull();
  });

  it("enforces exact approved page tuples, templates and origin-only referrers", () => {
    const page = EXAMPLES.page_view;
    for (const page_location of ["https://example.test/pricing?email=private@example.test", "https://example.test/invite/secret", "https://example.test/dashboard/team_123", "javascript:alert(1)", "https://evil.test/pricing"]) {
      expect(makeEvent({ name: "page_view", params: { ...page, page_location } })).toBeNull();
    }
    expect(makeEvent({ name: "page_view", params: { ...page, page_title: "Workspace private name" } })).toBeNull();
    expect(makeEvent({ name: "page_view", params: { ...page, page_type: "dashboard" } })).toBeNull();
    expect(makeEvent({ name: "page_view", params: { ...page, page_referrer: "https://search.example/?q=private" } })).toBeNull();
    expect(makeEvent({ name: "page_view", params: { page_location: "https://example.test/dashboard/[workspace]", page_title: "Dashboard", page_type: "dashboard" } })).not.toBeNull();
  });

  it("bounds item arrays, money and quantities and rejects nested private/unknown fields", () => {
    const itemParams = { currency: "USD", items: [ITEM] };
    for (const items of [[], Array.from({ length: ANALYTICS_LIMITS.items + 1 }, () => ITEM), [{ ...ITEM, email: "private@example.test" }], [{ ...ITEM, item_id: "price_secret" }], [{ ...ITEM, quantity: 0 }], [{ ...ITEM, quantity: 1.5 }], [{ ...ITEM, quantity: ANALYTICS_LIMITS.quantity + 1 }], [{ ...ITEM, price: Infinity }], [{ ...ITEM, price: -1 }]]) {
      expect(makeEvent({ name: "view_item", params: { ...itemParams, items } })).toBeNull();
    }
    expect(makeEvent({ name: "view_item", params: { ...itemParams, currency: "usd" } })).toBeNull();
    expect(makeEvent({ name: "view_item", params: { ...itemParams, currency: "XYZ" } })).toBeNull();
    expect(makeEvent({ name: "purchase", params: { ...EXAMPLES.purchase, value: NaN } })).toBeNull();
    expect(makeEvent({ name: "purchase", params: { ...EXAMPLES.purchase, value: undefined } })).toBeNull();
    expect(makeEvent({ name: "view_item", params: { ...itemParams, items: Array.from({ length: ANALYTICS_LIMITS.items }, () => ITEM) } })).not.toBeNull();
  });

  it("rejects sparse arrays and malformed policy objects without throwing", () => {
    const policy = policyFixture();
    expect(makeEvent({ name: "view_item", params: { currency: "USD", items: new Array(1) } })).toBeNull();
    expect(isValidAnalyticsPolicy({ ...policy, items: new Array(1) })).toBe(false);
    expect(isValidAnalyticsPolicy({ ...policy, pages: new Array(1) })).toBe(false);
    expect(isValidAnalyticsPolicy({ ...policy, locales: new Array(1) })).toBe(false);
  });

  it.each(["evt_notification", "store:invoice:evt_notification", "store:invoice:cus_customer", "store:charge:in_invoice", "private@example.test", "workspace_123", "https://example.test/payments/1"])("rejects non-transaction identity %s", (transaction_id) => {
    expect(makeEvent({ name: "purchase", params: { ...EXAMPLES.purchase, transaction_id } })).toBeNull();
  });

  it("returns an isolated payload and keeps key-event advice out of parameters", () => {
    const params = { ...EXAMPLES.view_item, items: [{ ...ITEM }] };
    const event = makeEvent({ name: "view_item", params });
    params.items[0].item_name = "mutated";
    expect(event?.params).toMatchObject({ items: [{ item_name: ITEM.item_name }] });
    expect(Object.entries(ANALYTICS_EVENTS).filter(([, event]) => event.keyEvent).map(([name]) => name)).toEqual(["sign_up", "purchase"]);
    expect(makeEvent({ name: "sign_up", params: { method: "password", key_event: true } })).toBeNull();
  });
});

describe("trusted policy and search buckets", () => {
  it.each(["private@example.test", "https://example.test/item", "token_secret", "user_private", "x".repeat(101)])("rejects unsafe catalog policy value %s", (value) => {
    const policy = policyFixture();
    policy.items = [{ item_id: value, item_name: value }];
    expect(isValidAnalyticsPolicy(policy)).toBe(false);
  });

  it("bounds the policy and rejects unsafe page or monetary definitions", () => {
    const base = policyFixture();
    for (const policy of [
      { ...base, items: Array.from({ length: ANALYTICS_LIMITS.catalog + 1 }, () => base.items[0]) },
      { ...base, currencyMinorUnits: { USD: -1 } }, { ...base, currencyMinorUnits: { USD: 1.5 } },
      { ...base, pages: [{ location: "https://example.test/?token=secret", title: "Pricing", type: "pricing" as const }] },
      { ...base, referrerOrigins: ["https://search.example/path"] }, { ...base, coupons: ["private@example.test"] },
    ]) {
      expect(isValidAnalyticsPolicy(policy)).toBe(false);
    }
  });

  it.each([[0, "0"], [1, "1_5"], [5, "1_5"], [6, "6_20"], [20, "6_20"], [21, "21_plus"], [-1, null], [1.5, null], [Infinity, null]])("buckets result count %s", (count, expected) => {
    expect(searchResultCountBucket(count)).toBe(expected);
  });
});

describe("declared producer coverage", () => {
  it("distinguishes operational, wired, extension and partial populations", () => {
    expect(getAnalyticsEventCoverage([])).toEqual({ status: "operational", wiredEvents: [], extensionEvents: [], requiredCapabilities: [], limitations: [] });
    expect(getAnalyticsEventCoverage(["sign_up", "email_verified"]).status).toBe("wired");
    expect(getAnalyticsEventCoverage(["site_search", "view_item"]).status).toBe("product_extension");
    expect(getAnalyticsEventCoverage(["view_item_list", "view_item"]).status).toBe("partial");
  });

  it("deduplicates required events, capabilities and scope limitations", () => {
    expect(getAnalyticsEventCoverage(["sign_up", "email_verified", "sign_up", "site_search"])).toEqual({
      status: "partial", wiredEvents: ["sign_up", "email_verified"], extensionEvents: ["site_search"],
      requiredCapabilities: ["accounts", "email_verification", "search"], limitations: ["browser_attribution", "search_completion_required"],
    });
  });

  it("declares pricing exposure and selection separately from a product detail extension", () => {
    expect(ANALYTICS_EVENTS.view_item_list.wiring.limitations).toContain("viewport_per_card");
    expect(ANALYTICS_EVENTS.select_item.wiring.limitations).toContain("billing_link_only");
    expect(ANALYTICS_EVENTS.view_item.wiring).toEqual({ status: "product_extension", locations: [], limitations: ["product_detail_required"] });
  });
});
