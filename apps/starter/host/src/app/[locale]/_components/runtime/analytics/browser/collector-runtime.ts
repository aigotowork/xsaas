/** @aiPurpose Connect consent, safe committed pages, declared interactions and bounded server attribution. */
import { SITE_URL } from "@xsaas/app/config/constants.ts";
import type { Locale } from "@xsaas/app/config/i18n/config.ts";
import { getPathname } from "@xsaas/saas-vinext/i18n/navigation.ts";
import { createAnalyticsEvent, ANALYTICS_LIMITS, type AnalyticsPolicy } from "@xsaas/saas-server/modules/analytics/index.ts";
import { getAnalyticsConsentSnapshot } from "@xsaas/saas-server/modules/analytics/consent/index.ts";
import { BROWSER_REFERRER_ORIGINS, canCollectBrowserAnalytics, selectBrowserPage, selectBrowserReferrer, selectBrowserVisit, selectPendingPageViews, type BrowserVisit, type BrowserVisitState, type PendingPageView, selectBrowserCta, selectBrowserAccountTransition, notifyBrowserAnalyticsReady, type BrowserItemReport } from "@xsaas/saas-server/modules/analytics/browser/index.ts";
import { revokeAnalyticsContextAction, syncAnalyticsContextAction } from "@xsaas/app/generated/actions/analytics-context.ts";
import type { AnalyticsContextSyncInput } from "@xsaas/saas-server/contracts/schemas/analytics-context.schema.ts";
import { usePublicConfigStore } from "@xsaas/saas-client/runtime/state/public-config.ts";
import { useSessionStore } from "@xsaas/saas-client/runtime/state/session.ts";
import { clearBrowserTagCookies, createBrowserTag } from "./google-tag";

const SITE_ORIGIN = new URL(SITE_URL).origin;
const MAX_CONTEXT_SYNC_ATTEMPTS = 2;

/**
 * @aiPurpose Own one consent period's tag and attribution; keep React effect replay idempotent.
 * @aiUsage Root collector supplies committed routes and calls reconcile synchronously on store changes.
 */
export function createBrowserCollector() {
  let route: { pathname: string; locale: Locale } | undefined;
  let tag: ReturnType<typeof createBrowserTag> | undefined;
  let identity: string | undefined;
  let contextAccount: string | null | undefined;
  let contextToken: string | undefined;
  let contextSignature: string | undefined;
  let contextCapturedAt = 0;
  let contextSynced = false;
  let cleanupRequested = false;
  let acquisitionReferrer = "";
  let visits: BrowserVisitState = {};
  let currentVisit: BrowserVisit | null = null;
  let pendingPageViews: readonly PendingPageView[] = [];
  let policy: AnalyticsPolicy | undefined;

  function stop({ revokeCookie = false, measurementId }: { revokeCookie?: boolean; measurementId?: string | null } = {}) {
    if (revokeCookie && !tag && !cleanupRequested) {
      clearBrowserTagCookies(measurementId);
    }
    tag?.stop();
    tag = undefined;
    identity = undefined;
    contextAccount = undefined;
    visits = {};
    currentVisit = null;
    pendingPageViews = selectPendingPageViews({ pending: pendingPageViews, allowed: false });
    policy = undefined;
    contextSignature = undefined;
    contextCapturedAt = 0;
    contextSynced = false;
    acquisitionReferrer = "";
    const token = contextToken;
    contextToken = undefined;
    if (token || (revokeCookie && !cleanupRequested)) {
      cleanupRequested = true;
      void revokeAnalyticsContextAction(token ? { contextToken: token } : {}).catch(() => {
        // Analysis is best-effort; a failed revoke must never break application navigation.
      });
    }
  }

  function reconcile() {
    if (!route) {
      return;
    }
    const config = usePublicConfigStore.getState().publicConfig?.analytics;
    const consent = getAnalyticsConsentSnapshot();
    if (!config || !consent.revision || !canCollectBrowserAnalytics({ ...config, consent: consent.status })) {
      stop({ revokeCookie: Boolean(config), measurementId: config?.measurementId });
      return;
    }
    const measurementId = config.measurementId;
    if (!measurementId) {
      return;
    }
    const account = useSessionStore.getState().session?.userId ?? null;
    const { grantIdentity, accountChanged } = reconcileGrant({ measurementId, revision: consent.revision, account });
    const activeTag = preparePageView({ currentRoute: route, measurementId });
    if (!activeTag?.isReady()) {
      return;
    }
    const sentPageViews = flushPendingPageViews(activeTag);
    notifyBrowserAnalyticsReady();
    if (sentPageViews === 0 && !accountChanged) {
      return;
    }
    readAttributionContext({ activeTag, grantIdentity, capturedAccount: account, revision: consent.revision });
  }

  function preparePageView({ currentRoute, measurementId }: { currentRoute: { pathname: string; locale: Locale }; measurementId: string }) {
    const definition = selectBrowserPage(currentRoute.pathname);
    const page = definition ? {
      location: SITE_ORIGIN + getPathname({ href: definition.pathname, locale: currentRoute.locale }),
      title: definition.title,
      type: definition.type,
    } : null;
    const navigationKey = `${currentRoute.locale}:${currentRoute.pathname}`;
    if (!page) {
      visits = selectBrowserVisit({ state: visits, navigationKey, page: null }).state;
      currentVisit = null;
      policy = undefined;
      tag?.pause();
      return;
    }
    const previousPage = visits.page;
    policy = {
      locales: [currentRoute.locale], items: [], currencyMinorUnits: {},
      pages: previousPage ? [page, previousPage] : [page],
      referrerOrigins: BROWSER_REFERRER_ORIGINS,
    };
    const nextVisit = { page, referrer: previousPage?.location ?? (visits.navigationKey === undefined ? acquisitionReferrer : "") };
    const initialEvent = createAnalyticsEvent({
      name: "page_view", source: "browser", policy,
      params: { page_location: page.location, page_title: page.title, page_type: page.type, app_locale: currentRoute.locale },
    });
    if (!initialEvent) {
      tag?.pause();
      return;
    }
    if (!tag) {
      tag = createBrowserTag({ measurementId, initialVisit: nextVisit, onReady: reconcile });
    }
    tag.setPage(currentVisit?.page.location === page.location ? currentVisit : nextVisit);
    const selected = selectBrowserVisit({ state: visits, navigationKey, page, initialReferrer: acquisitionReferrer });
    visits = selected.state;
    if (selected.visit) {
      currentVisit = selected.visit;
      const event = createAnalyticsEvent({
        name: "page_view", source: "browser", policy,
        params: {
          ...initialEvent.params,
          ...(currentVisit.referrer ? { page_referrer: currentVisit.referrer } : {}),
        },
      });
      if (event?.name === "page_view") {
        pendingPageViews = selectPendingPageViews({ pending: pendingPageViews, allowed: true, entry: { event, visit: currentVisit } });
      }
    }
    return tag;
  }

  function readAttributionContext({ activeTag, grantIdentity, capturedAccount, revision }: {
    activeTag: ReturnType<typeof createBrowserTag>; grantIdentity: string; capturedAccount: string | null; revision: string;
  }) {
    contextToken ??= createContextToken();
    activeTag.readContext((context) => {
      // Late tag callbacks cannot restore a withdrawn grant or attach a previous account's context.
      if (grantIdentity !== identity || capturedAccount !== contextAccount || !contextToken || !currentVisit
        || getAnalyticsConsentSnapshot().status !== "granted") {
        return;
      }
      const signature = JSON.stringify([context.clientId, context.sessionId]);
      const changed = signature !== contextSignature || Date.now() - contextCapturedAt >= ANALYTICS_LIMITS.contextAgeMs;
      if (!changed && contextSynced) {
        return;
      }
      if (changed && contextSignature) {
        const previousToken = contextToken;
        contextToken = createContextToken();
        void revokeAnalyticsContextAction({ contextToken: previousToken }).catch(() => {
          // Old contexts remain time-bounded if the network is unavailable.
        });
      }
      if (changed) {
        contextSignature = signature;
        contextCapturedAt = Date.now();
        contextSynced = false;
      }
      void syncContext({ context, consentRevision: revision, grantIdentity, account: capturedAccount }).catch(() => {
        // Attribution must never change the result of a user action.
      });
    });
  }

  function reconcileGrant({ measurementId, revision, account }: { measurementId: string; revision: string; account: string | null }) {
    const grantIdentity = browserGrantIdentity({ measurementId, revision });
    if (identity !== grantIdentity) {
      stop();
      identity = grantIdentity;
      contextAccount = account;
      cleanupRequested = false;
      acquisitionReferrer = selectBrowserReferrer(document.referrer);
    }
    const accountChanged = contextAccount !== account;
    if (accountChanged && contextAccount !== undefined) {
      const transition = selectBrowserAccountTransition({ previousAccount: contextAccount, nextAccount: account });
      if (transition === "revoke") {
        const token = contextToken;
        contextToken = undefined;
        contextSignature = undefined;
        contextCapturedAt = 0;
        if (token) {
          void revokeAnalyticsContextAction({ contextToken: token }).catch(() => {
            // A failed context cleanup cannot block logout or account switching.
          });
        }
      }
      contextAccount = account;
      contextSynced = false;
    }
    return { grantIdentity, accountChanged };
  }

  function flushPendingPageViews(activeTag: ReturnType<typeof createBrowserTag>): number {
    const queued = pendingPageViews;
    pendingPageViews = [];
    for (const entry of queued) {
      activeTag.send(entry);
    }
    return queued.length;
  }

  async function syncContext({ context, consentRevision, grantIdentity, account }: ContextSync) {
    for (let attempt = 0; attempt < MAX_CONTEXT_SYNC_ATTEMPTS; attempt++) {
      const token = contextToken;
      if (!token || identity !== grantIdentity || contextAccount !== account) {
        return;
      }
      const result = await syncAnalyticsContextAction({ contextToken: token, ...context, consentRevision });
      if (identity !== grantIdentity || contextToken !== token || contextAccount !== account) {
        return;
      }
      if (result?.data?.contextId) {
        contextSynced = true;
        return;
      }
      if (!result?.data || attempt + 1 === MAX_CONTEXT_SYNC_ATTEMPTS) {
        return;
      }
      // A server refusal is authoritative: retry once with a fresh capability, never a supplied user ID.
      contextToken = createContextToken();
      void revokeAnalyticsContextAction({ contextToken: token }).catch(() => {
        // Server expiry bounds stale context if this cleanup cannot reach the server.
      });
    }
  }

  return {
    setRoute: (nextRoute: { pathname: string; locale: Locale }) => {
      route = nextRoute;
      reconcile();
    },
    reconcile,
    stop,
    reportItem: ({ name, item }: BrowserItemReport): boolean => {
      const config = usePublicConfigStore.getState().publicConfig?.analytics;
      const consent = getAnalyticsConsentSnapshot();
      if (!config?.measurementId || !consent.revision
        || !canCollectBrowserAnalytics({ ...config, consent: consent.status })
        || identity !== browserGrantIdentity({ measurementId: config.measurementId, revision: consent.revision })
        || !tag?.isReady() || !currentVisit || !policy || route?.pathname !== "/pricing"
        || item.params.app_locale !== route.locale || document.visibilityState !== "visible") {
        return false;
      }
      const event = createAnalyticsEvent({
        name, source: "browser", params: item.params,
        policy: { ...policy, items: item.params.items, currencyMinorUnits: item.currencyMinorUnits },
      });
      if (!event) {
        return false;
      }
      tag.send({ event, visit: currentVisit });
      return true;
    },
    click: (event: MouseEvent) => {
      reconcile();
      if (!tag?.isReady() || !currentVisit || !policy || !route
        || currentVisit.page.type === "dashboard" || currentVisit.page.type === "settings") {
        return;
      }
      const control = event.target instanceof Element ? event.target.closest("[data-analytics-cta]") : null;
      if (!control) {
        return;
      }
      const analyticsEvent = selectBrowserCta({
        cta: control.getAttribute("data-analytics-cta"),
        placement: control.getAttribute("data-analytics-placement"),
        disabled: control.matches(":disabled") || control.closest("[inert], [aria-disabled='true']") !== null,
        trusted: event.isTrusted,
        primary: event.button === 0,
        prevented: event.defaultPrevented,
        nativeControl: control instanceof HTMLButtonElement || control instanceof HTMLAnchorElement,
        locale: route.locale,
        policy,
      });
      if (analyticsEvent) {
        tag.send({ event: analyticsEvent, visit: currentVisit });
      }
    },
  };
}

function browserGrantIdentity({ measurementId, revision }: { measurementId: string; revision: string }): string {
  return JSON.stringify([measurementId, revision]);
}

function createContextToken(): string {
  return Array.from(crypto.getRandomValues(new Uint8Array(32)), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

interface ContextSync {
  context: Pick<AnalyticsContextSyncInput, "clientId" | "sessionId">;
  consentRevision: string;
  grantIdentity: string;
  account: string | null;
}
