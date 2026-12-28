/** @aiPurpose Verify fail-closed collection and visit sequence/privacy rules without mocking the browser. */
import { describe, expect, it } from "vitest";
import { DEFAULT_LOCALE } from "@xsaas/app/config/i18n/config.ts";
import { createAnalyticsEvent } from "../catalog/events";
import type { AnalyticsPolicy } from "../contracts";
import { BROWSER_REFERRER_ORIGINS, MAX_PENDING_PAGE_VIEWS, canCollectBrowserAnalytics, getBrowserPageParameters, selectBrowserPage, selectBrowserReferrer, selectBrowserVisit, selectPendingPageViews, type BrowserVisitState, type PendingPageView, type SafeAnalyticsPage } from "./navigation";

const ORIGIN = "https://analytics.example";
const HOME: SafeAnalyticsPage = { location: `${ORIGIN}/`, title: "Home", type: "marketing" };
const PRICING: SafeAnalyticsPage = { location: `${ORIGIN}/pricing`, title: "Pricing", type: "pricing" };

describe("browser collection permission", () => {
  it("requires explicit consent, deployment enablement and a valid stream", () => {
    for (const consent of ["unknown", "denied"] as const) {
      expect(canCollectBrowserAnalytics({ enabled: true, measurementId: "G-TEST1234", consent })).toBe(false);
    }
    expect(canCollectBrowserAnalytics({ enabled: false, measurementId: "G-TEST1234", consent: "granted" })).toBe(false);
    for (const measurementId of [null, "", "123456", "G-TEST1234&l=other", "https://example.test"]) {
      expect(canCollectBrowserAnalytics({ enabled: true, measurementId, consent: "granted" })).toBe(false);
    }
    expect(canCollectBrowserAnalytics({ enabled: true, measurementId: "G-TEST1234", consent: "granted" })).toBe(true);
  });
});

describe("committed browser visits", () => {
  it("bounds the loading buffer, keeps the first allowed view and drops everything on denial", () => {
    let pending: readonly PendingPageView[] = [];
    for (let index = 0; index < MAX_PENDING_PAGE_VIEWS + 3; index++) {
      const page = { ...HOME, location: `${ORIGIN}/page-${index}` };
      pending = selectPendingPageViews({
        pending, allowed: true,
        entry: { event: { name: "page_view", params: { page_location: page.location, page_title: page.title, page_type: page.type } }, visit: { page, referrer: "" } },
      });
    }
    expect(pending).toHaveLength(MAX_PENDING_PAGE_VIEWS);
    expect(pending[0].visit.page.location).toBe(`${ORIGIN}/page-0`);
    expect(pending.at(-1)?.visit.page.location).toBe(`${ORIGIN}/page-${MAX_PENDING_PAGE_VIEWS + 2}`);
    for (const consent of ["unknown", "denied"] as const) {
      const allowed = canCollectBrowserAnalytics({ enabled: true, measurementId: "G-TEST1234", consent });
      expect(selectPendingPageViews({ pending, allowed })).toEqual([]);
    }
  });

  it("sends the first allowed visit once, including Strict Mode and same-path updates", () => {
    const first = selectBrowserVisit({ state: {}, navigationKey: "/", page: HOME });
    expect(first.visit).toEqual({ page: HOME, referrer: "" });
    expect(selectBrowserVisit({ state: first.state, navigationKey: "/", page: HOME }).visit).toBeNull();
  });

  it("counts A→B→A and preserves the preceding safe page as referrer", () => {
    let state: BrowserVisitState = {};
    const visits = [HOME, PRICING, HOME].map((page) => {
      const result = selectBrowserVisit({ state, navigationKey: page.location, page });
      state = result.state;
      return result.visit;
    });
    expect(visits).toEqual([
      { page: HOME, referrer: "" },
      { page: PRICING, referrer: HOME.location },
      { page: HOME, referrer: PRICING.location },
    ]);
  });

  it("counts distinct private pathname commits that share the same redacted template", () => {
    const page = { ...HOME, location: `${ORIGIN}/dashboard/teams/[workspace]`, title: "Workspace", type: "dashboard" } as const;
    const first = selectBrowserVisit({ state: {}, navigationKey: "/dashboard/teams/alpha", page });
    expect(selectBrowserVisit({ state: first.state, navigationKey: "/dashboard/teams/beta", page }).visit?.page).toEqual(page);
  });

  it("does not treat an unsupported route as a page or referral and allows returning", () => {
    const first = selectBrowserVisit({ state: {}, navigationKey: "/", page: HOME });
    const unknown = selectBrowserVisit({ state: first.state, navigationKey: "/unknown/private-value", page: null });
    expect(unknown.visit).toBeNull();
    expect(selectBrowserVisit({ state: unknown.state, navigationKey: "/", page: HOME }).visit).toEqual({ page: HOME, referrer: "" });
  });
});

describe("safe page policy", () => {
  it("allows only exact approved origins and strips their complete URL suffix", () => {
    const origin = BROWSER_REFERRER_ORIGINS[0];
    const referrer = selectBrowserReferrer(`${origin}/private/path?q=person@example.test#token`);
    expect(referrer).toBe(origin);
    expect(selectBrowserVisit({ state: {}, navigationKey: "/", page: HOME, initialReferrer: referrer }).visit?.referrer).toBe(origin);
    for (const raw of ["https://tenant.google.com/path", "https://www.google.com.evil.test/path", "https://customer.example.test/private", "http://www.google.com/", "https://person:secret@www.google.com/path", "invalid"]) {
      expect(selectBrowserReferrer(raw)).toBe("");
    }
  });

  it("recognizes the existing public acquisition routes", () => {
    expect(selectBrowserPage("/")?.type).toBe("marketing");
    expect(selectBrowserPage("/pricing")?.type).toBe("pricing");
    expect(selectBrowserPage("/sign-up")?.type).toBe("auth");
  });

  it("redacts tenant/verification details before initial config and manual views", () => {
    const path = "/dashboard/teams/private-team-984/billing";
    const definition = selectBrowserPage(path);
    expect(definition?.pathname).toBe("/dashboard/teams/[workspace]/billing");
    if (!definition) {
      throw new Error("Expected a known workspace billing route");
    }
    const page = { location: ORIGIN + definition.pathname, title: definition.title, type: definition.type };
    const params = getBrowserPageParameters({ page, referrer: "" });
    const policy: AnalyticsPolicy = { locales: [DEFAULT_LOCALE], items: [], currencyMinorUnits: {}, pages: [page] };
    expect(createAnalyticsEvent({ name: "page_view", params: { ...params, page_referrer: undefined }, source: "browser", policy })).toBeNull();
    const { page_referrer: __emptyReferrer, ...eventParams } = params;
    expect(createAnalyticsEvent({ name: "page_view", params: { ...eventParams, page_type: page.type }, source: "browser", policy })?.name).toBe("page_view");
    expect(JSON.stringify(params)).not.toContain("private-team-984");
    expect(selectBrowserPage("/reset-password")?.pathname).toBe("/reset-password");
  });

  it("fails closed on unknown paths, query/hash inputs and dynamic public content without an approved catalog", () => {
    for (const path of ["/unknown/person@example.test", "/blog/private-slug", "/docs/unapproved", "/sign-up?email=person@example.test", "/pricing#private", "https://evil.test/"]) {
      expect(selectBrowserPage(path)).toBeNull();
    }
  });
});
