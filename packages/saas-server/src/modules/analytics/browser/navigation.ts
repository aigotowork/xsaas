/** @aiPurpose Select safe page metadata and count committed visits without retaining navigation history. */
import { STATIC_PUBLIC_ROUTES, BLOG_LISTING_ROUTES } from "@xsaas/app/config/constants/public-site/public-routes.ts";
import { isAnalyticsMeasurementId } from "@xsaas/app/config/analytics.ts";
import type { AnalyticsConsent, AnalyticsEvent, AnalyticsPolicy, AnalyticsValue } from "../contracts";

const AUTH_PATHS = ["/sign-in", "/sign-up", "/forgot-password", "/reset-password", "/verify-email", "/team-invite"];
const MAX_NAVIGATION_PATH_LENGTH = 2048;
export const MAX_PENDING_PAGE_VIEWS = 8;
export const BROWSER_REFERRER_ORIGINS = [
  "https://www.google.com", "https://www.google.ca", "https://www.google.co.uk",
  "https://www.bing.com", "https://duckduckgo.com", "https://search.yahoo.com", "https://github.com",
] as const;
const PRIVATE_PAGES = [
  { pattern: /^\/dashboard$/, pathname: "/dashboard", title: "Dashboard", type: "dashboard" },
  { pattern: /^\/dashboard\/billing$/, pathname: "/dashboard/billing", title: "Billing", type: "dashboard" },
  { pattern: /^\/dashboard\/billing\/history$/, pathname: "/dashboard/billing/history", title: "Billing history", type: "dashboard" },
  { pattern: /^\/dashboard\/teams$/, pathname: "/dashboard/teams", title: "Workspaces", type: "dashboard" },
  { pattern: /^\/dashboard\/teams\/create$/, pathname: "/dashboard/teams/create", title: "Create workspace", type: "dashboard" },
  { pattern: /^\/dashboard\/teams\/[^/]+\/billing$/, pathname: "/dashboard/teams/[workspace]/billing", title: "Workspace billing", type: "dashboard" },
  { pattern: /^\/dashboard\/teams\/[^/]+$/, pathname: "/dashboard/teams/[workspace]", title: "Workspace", type: "dashboard" },
  { pattern: /^\/settings$/, pathname: "/settings", title: "Settings", type: "settings" },
  { pattern: /^\/settings\/(?:sessions|security|api-mcp)$/, pathname: "/settings/[section]", title: "Account settings", type: "settings" },
] as const;

/**
 * @aiPurpose Classify actual public pages and explicit private templates; unknown paths produce no event.
 * @aiUsage Pass the locale-free committed pathname from the application navigation hook.
 */
export function selectBrowserPage(pathname: string): BrowserPage | null {
  if (typeof pathname !== "string" || pathname.length > MAX_NAVIGATION_PATH_LENGTH || /[?#\\\u0000-\u0020\u007f]/.test(pathname)) {
    return null;
  }
  if (STATIC_PUBLIC_ROUTES.some((page) => page.pathname === pathname)) {
    return { pathname, title: pathname === "/" ? "Home" : pathname === "/pricing" ? "Pricing" : "Public page", type: pathname === "/pricing" ? "pricing" : "marketing" };
  }
  if (BLOG_LISTING_ROUTES.some((page) => page.pathname === pathname)) {
    return { pathname, title: "Blog", type: "blog" };
  }
  if (AUTH_PATHS.includes(pathname)) {
    return { pathname, title: "Authentication", type: "auth" };
  }
  if (pathname === "/docs" || pathname === "/docs/api") {
    return { pathname, title: "Documentation", type: "docs" };
  }
  const page = PRIVATE_PAGES.find(({ pattern }) => pattern.test(pathname));
  return page ? { pathname: page.pathname, title: page.title, type: page.type } : null;
}

/**
 * @aiPurpose Keep the deployment/consent gate fail-closed, independently of script readiness.
 * @aiUsage Call before inserting a tag and before each event or context operation.
 */
export function canCollectBrowserAnalytics({ enabled, measurementId, consent }: {
  enabled: boolean;
  measurementId: string | null | undefined;
  consent: AnalyticsConsent;
}): boolean {
  return enabled && consent === "granted" && isAnalyticsMeasurementId(measurementId);
}

/**
 * @aiPurpose Preserve only known search/referral origins without leaking paths, queries or private subdomains.
 * @aiUsage Call after consent for the first document referrer; unknown origins are deliberately omitted.
 */
export function selectBrowserReferrer(referrer: string): string {
  if (referrer.length > MAX_NAVIGATION_PATH_LENGTH) {
    return "";
  }
  try {
    const url = new URL(referrer);
    return !url.username && !url.password && BROWSER_REFERRER_ORIGINS.some((origin) => origin === url.origin) ? url.origin : "";
  } catch {
    return "";
  }
}

/**
 * @aiPurpose Count A→B→A while suppressing repeat effects and non-page URL changes.
 * @aiUsage Keep one state per active consent period; reset it on denial or deployment changes.
 */
export function selectBrowserVisit({ state, navigationKey, page, initialReferrer = "" }: {
  state: BrowserVisitState;
  navigationKey: string;
  page: SafeAnalyticsPage | null;
  initialReferrer?: string;
}): { state: BrowserVisitState; visit: BrowserVisit | null } {
  if (navigationKey === state.navigationKey) {
    return { state, visit: null };
  }
  return {
    state: { navigationKey, page },
    visit: page ? { page, referrer: state.page?.location ?? (state.navigationKey === undefined ? initialReferrer : "") } : null,
  };
}

/**
 * @aiPurpose Supply safe defaults before tag config and on every manual event.
 * @aiUsage Only pass pages selected from the explicit route policy; never use document metadata.
 */
export function getBrowserPageParameters(visit: BrowserVisit) {
  return { page_location: visit.page.location, page_title: visit.page.title, page_referrer: visit.referrer };
}

/**
 * @aiPurpose Bound consented views while the official tag loads; withdrawal drops the whole buffer.
 * @aiUsage Queue only validated page events; retain the first allowed page and the newest committed visits.
 */
export function selectPendingPageViews({ pending, allowed, entry }: {
  pending: readonly PendingPageView[];
  allowed: boolean;
  entry?: PendingPageView;
}): readonly PendingPageView[] {
  if (!allowed) {
    return [];
  }
  if (!entry) {
    return pending;
  }
  const appended = [...pending, entry];
  return appended.length <= MAX_PENDING_PAGE_VIEWS ? appended : [appended[0], ...appended.slice(-(MAX_PENDING_PAGE_VIEWS - 1))];
}

interface BrowserPage {
  pathname: string;
  title: string;
  type: AnalyticsValue<"page_type">;
}

export type SafeAnalyticsPage = AnalyticsPolicy["pages"][number];

export interface BrowserVisitState {
  navigationKey?: string;
  page?: SafeAnalyticsPage | null;
}

export interface BrowserVisit {
  page: SafeAnalyticsPage;
  referrer: string;
}

export interface PendingPageView {
  event: AnalyticsEvent<"page_view">;
  visit: BrowserVisit;
}
