import { afterEach, expect, test } from "vitest";
import { createMemoryRouter, matchRoutes } from "react-router";
import { ENABLED_LOCALES } from "@xsaas/app/config/i18n/config.ts";
import { localizedPathname } from "@xsaas/i18n/localized-pathname.ts";
import { cmsConfig } from "@xsaas/app/config/cms-collections.ts";
import { createAdminRoutes } from "../app";
import { adminRouteContext } from "../testing/route-context.fixture";
import { redirect } from "../runtime/errors";
import { composeAdminFeatures } from "./compose";
import { billingAdminFeature, cmsAdminFeature, discoveryAdminFeature, identityAdminFeature, platformAdminFeature, supportAdminFeature } from "./features";

const context = adminRouteContext();
afterEach(() => context.queryClient.clear());
const features = [identityAdminFeature, billingAdminFeature, cmsAdminFeature, supportAdminFeature, discoveryAdminFeature, platformAdminFeature];
const screens = composeAdminFeatures({ context, features });
const routes = createAdminRoutes({ screens, context });

test.each(ENABLED_LOCALES)("loader redirects preserve one %s basename and query context", async (locale) => {
  const basename = localizedPathname({ pathname: "/", locale });
  const href = "/admin/cms/navigation/docs?entryId=entry%2Fone&node=child&panel=details";
  const router = createMemoryRouter([
    { path: "/admin/debug", loader: () => redirect({ href, locale }) },
    { path: "/admin/cms/navigation/docs", loader: () => null },
  ], { basename, initialEntries: [localizedPathname({ pathname: "/admin/debug", locale })] });
  try {
    await expect.poll(() => router.state.initialized && router.state.navigation.state === "idle").toBe(true);
    expect(router.state.errors).toBeNull();
    expect(router.state.location.pathname).toBe(localizedPathname({ pathname: "/admin/cms/navigation/docs", locale }));
    expect(router.state.location.search).toBe(new URL(href, "https://router.invalid").search);
  } finally {
    router.dispose();
  }
});

// The historical URL boundary is an independent compatibility fixture, never a runtime registry.
const legacyPaths = [
  "/admin", "/admin/analytics", "/admin/api", "/admin/api-keys", "/admin/blocked-emails",
  "/admin/billing", "/admin/billing/audit", "/admin/billing/audit/reviews", "/admin/billing/catalog",
  "/admin/billing/catalog/bindings", "/admin/billing/catalog/editor", "/admin/billing/catalog/:collection/:id/:revision",
  "/admin/billing/fulfillments", "/admin/billing/fulfillments/:fulfillmentId", "/admin/billing/operations",
  "/admin/billing/operations/:operationId", "/admin/billing/purchases", "/admin/billing/purchases/:purchaseId",
  "/admin/billing/reviews/:kind/:id", "/admin/billing/subscriptions", "/admin/billing/workspaces",
  "/admin/billing/workspaces/:workspaceId", "/admin/billing/workspaces/:workspaceId/fulfillments/:fulfillmentId",
  "/admin/billing/workspaces/:workspaceId/operations/:operationId", "/admin/promotions",
  "/admin/cms", "/admin/cms/docs/navigation", "/admin/cms/media", "/admin/cms/media/:mediaId",
  "/admin/cms/navigation/:siteKey", "/admin/cms/tags", "/admin/cms/tags/new", "/admin/cms/tags/:id",
  "/admin/config", "/admin/database", "/admin/debug", "/admin/feedback", "/admin/feedback/:feedbackId",
  "/admin/jobs", "/admin/mail", "/admin/mail/compose", "/admin/mail/operations", "/admin/mail/sent",
  "/admin/mail/:conversationId", "/admin/notifications", "/admin/notifications/:notificationId", "/admin/oauth-apps",
  "/admin/resources", "/admin/seo", "/admin/seo/checks", "/admin/seo/pages", "/admin/seo/pages/detail",
  "/admin/seo/sitemap", "/admin/system", "/admin/teams", "/admin/teams/:teamId", "/admin/users/:userId",
];

test.each(legacyPaths)("retains the existing management URL %s", (pattern) => {
  const path = pattern.replace(/:[^/]+/g, "fixture-id");
  const leaf = matchRoutes(routes, path)?.at(-1);
  expect(leaf?.route.path).toBe(pattern);
});

test("configured collections contribute list/new/edit routes to the same router", () => {
  for (const collection of Object.keys(cmsConfig.collections)) {
    const base = `/admin/cms/${collection}`;
    expect(matchRoutes(routes, base)?.at(-1)?.route.index).toBe(true);
    expect(matchRoutes(routes, `${base}/new`)?.at(-1)?.route.path).toBe("new");
    expect(matchRoutes(routes, `${base}/saved-entry`)?.at(-1)?.params.entryId).toBe("saved-entry");
  }
});

test.each(["/admin/mail/compose", "/admin/mail/sent", "/admin/mail/operations", "/admin/cms/tags/new", "/admin/seo/pages/detail"])("static task %s wins over dynamic details", (path) => {
  expect(matchRoutes(routes, path)?.at(-1)?.route.path).toBe(path);
});

test("uninstalled or disabled features resolve to the Admin missing-route boundary", () => {
  const selected = composeAdminFeatures({ features: [identityAdminFeature, cmsAdminFeature], context: { ...context, capabilities: { cms: false } } });
  const limited = createAdminRoutes({ screens: selected, context });
  expect(matchRoutes(limited, "/admin")?.at(-1)?.route.path).toBe("/admin");
  for (const path of ["/admin/cms", "/admin/billing", "/admin/unknown"]) {
    expect(matchRoutes(limited, path)?.at(-1)?.route.path).toBe("/admin/*");
  }
});
