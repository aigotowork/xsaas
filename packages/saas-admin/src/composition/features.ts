import { cmsConfig } from "@xsaas/app/config/cms-collections.ts";
import { getCmsNavigations } from "@xsaas/saas-server/modules/cms/navigation/cms-navigation-config.ts";
import { localizedCmsLabel } from "@xsaas/saas-server/modules/cms/configuration/localized-label.ts";
import { createCmsCollectionRoute } from "../features/cms/[collection]/_workspace/workspace";
import type { AdminFeatureContribution, AdminScreenInput } from "./contracts";

/** @aiPurpose Supply existing identity management tasks as one selectable Admin contribution. @aiUsage Select this value in the application Admin composition. */
export const identityAdminFeature: AdminFeatureContribution = {
  key: "identity",
  screens: [
    { path: "/admin/blocked-emails", load: () => import("../features/blocked-emails/screen"), navigation: { group: "customers", label: (labels) => labels.shell.blockedEmails() }, },
    { path: "/admin", load: () => import("../features/screen"), navigation: { group: "customers", label: (labels) => labels.shell.users() }, },
    { path: "/admin/teams/:teamId", load: () => import("../features/teams/[teamId]/screen"), },
    { path: "/admin/teams", load: () => import("../features/teams/screen"), navigation: { group: "customers", label: (labels) => labels.shell.workspaces() }, },
    { path: "/admin/users/:userId", load: () => import("../features/users/[userId]/screen"), },
  ],
};

/** @aiPurpose Supply existing billing management tasks as one selectable Admin contribution. @aiUsage Select this value in the application Admin composition. */
export const billingAdminFeature: AdminFeatureContribution = {
  key: "billing",
  screens: [
    { path: "/admin/billing/audit", load: () => import("../features/billing/audit/screen"), navigation: { group: "commerce", label: (labels) => labels.billing.audit() }, },
    { path: "/admin/billing/audit/reviews", load: () => import("../features/billing/audit/reviews/screen"), },
    { path: "/admin/billing/catalog/:collection/:id/:revision", load: () => import("../features/billing/catalog/[collection]/[id]/[revision]/screen"), },
    { path: "/admin/billing/catalog/bindings", load: () => import("../features/billing/catalog/bindings/screen"), },
    { path: "/admin/billing/catalog/editor", load: () => import("../features/billing/catalog/editor/screen"), },
    { path: "/admin/billing/catalog", load: () => import("../features/billing/catalog/screen"), navigation: { group: "commerce", label: (labels) => labels.billing.catalog() }, },
    { path: "/admin/billing/fulfillments/:fulfillmentId", load: () => import("../features/billing/fulfillments/[fulfillmentId]/screen"), },
    { path: "/admin/billing/fulfillments", load: () => import("../features/billing/fulfillments/screen"), navigation: { group: "commerce", label: (labels) => labels.commerce.fulfillments() }, },
    { path: "/admin/billing/operations/:operationId", load: () => import("../features/billing/operations/[operationId]/screen"), },
    { path: "/admin/billing/operations", load: () => import("../features/billing/operations/screen"), navigation: { group: "commerce", label: (labels) => labels.billing.operations() }, },
    { path: "/admin/billing", load: () => import("../features/billing/screen"), navigation: { group: "commerce", label: (labels) => labels.billing.workbench() }, },
    { path: "/admin/billing/purchases/:purchaseId", load: () => import("../features/billing/purchases/[purchaseId]/screen"), },
    { path: "/admin/billing/purchases", load: () => import("../features/billing/purchases/screen"), navigation: { group: "commerce", label: (labels) => labels.commerce.purchases() }, },
    { path: "/admin/billing/reviews/:kind/:id", load: () => import("../features/billing/reviews/[kind]/[id]/screen"), },
    { path: "/admin/billing/subscriptions", load: () => import("../features/billing/subscriptions/screen"), navigation: { group: "commerce", label: (labels) => labels.commerce.subscriptions() }, },
    { path: "/admin/billing/workspaces/:workspaceId/fulfillments/:fulfillmentId", load: () => import("../features/billing/workspaces/[workspaceId]/fulfillments/[fulfillmentId]/screen"), },
    { path: "/admin/billing/workspaces/:workspaceId/operations/:operationId", load: () => import("../features/billing/workspaces/[workspaceId]/operations/[operationId]/screen"), },
    { path: "/admin/billing/workspaces/:workspaceId", load: () => import("../features/billing/workspaces/[workspaceId]/screen"), },
    { path: "/admin/billing/workspaces", load: () => import("../features/billing/workspaces/screen"), navigation: { group: "commerce", label: (labels) => labels.billing.workspaces() }, },
    { path: "/admin/promotions", load: () => import("../features/promotions/screen"), navigation: { group: "commerce", label: (labels) => labels.promotion.title() }, },
  ],
};

/** @aiPurpose Supply existing cms management tasks as one selectable Admin contribution. @aiUsage Select this value in the application Admin composition. */
export const cmsAdminFeature: AdminFeatureContribution = {
  key: "cms",
  screens: [
    { path: "/admin/cms/docs/navigation", load: () => import("../features/cms/docs/navigation/screen"), capability: "cms", },
    { path: "/admin/cms/media/:mediaId", load: () => import("../features/cms/media/[mediaId]/screen"), capability: "cms", },
    { path: "/admin/cms/media", load: () => import("../features/cms/media/screen"), capability: "cms", navigation: { group: "content", label: (labels) => labels.shell.media() }, },
    { path: "/admin/cms/navigation/:siteKey", load: () => import("../features/cms/navigation/[siteKey]/screen"), capability: "cms", },
    { path: "/admin/cms", load: () => import("../features/cms/screen"), capability: "cms", navigation: { group: "content", label: (labels) => `${labels.shell.cms()} · ${labels.shell.overview()}` }, },
    { path: "/admin/cms/tags/:id", load: () => import("../features/cms/tags/[id]/screen"), capability: "cms", },
    { path: "/admin/cms/tags/new", load: () => import("../features/cms/tags/new/screen"), capability: "cms", },
    { path: "/admin/cms/tags", load: () => import("../features/cms/tags/screen"), capability: "cms", navigation: { group: "content", label: (labels) => labels.shell.tags() }, },
    ...Object.keys(cmsConfig.collections).map((collection) => ({
      path: `/admin/cms/${collection}`,
      capability: "cms" as const,
      createRoute: (context: import("./contracts").AdminRouteContext) => createCmsCollectionRoute({ collection, context }),
      navigation: {
        group: "content" as const,
        label: (labels: import("./labels").AdminNavigationLabels) => localizedCmsLabel({ label: cmsConfig.collections[collection as keyof typeof cmsConfig.collections].labels.plural, translate: labels.cms.format }),
      },
    })),
    ...getCmsNavigations().map((navigation) => ({
      path: `/admin/cms/navigation/${navigation.navigationKey}`,
      capability: "cms" as const,
      load: async () => {
        const screen = await import("../features/cms/navigation/[siteKey]/screen");
        return { loadScreen: (input: AdminScreenInput) => screen.loadScreen({ ...input, params: { ...input.params, siteKey: navigation.navigationKey } }) };
      },
      navigation: {
        group: "content" as const,
        label: (labels: import("./labels").AdminNavigationLabels) => localizedCmsLabel({ label: navigation.label, translate: labels.cms.format }),
      },
    })),
  ],
};

/** @aiPurpose Supply existing support management tasks as one selectable Admin contribution. @aiUsage Select this value in the application Admin composition. */
export const supportAdminFeature: AdminFeatureContribution = {
  key: "support",
  screens: [
    { path: "/admin/feedback/:feedbackId", load: () => import("../features/feedback/[feedbackId]/screen"), },
    { path: "/admin/feedback", load: () => import("../features/feedback/screen"), navigation: { group: "support", label: (labels) => labels.shell.feedback() }, },
    { path: "/admin/mail/:conversationId", load: () => import("../features/mail/[conversationId]/screen"), },
    { path: "/admin/mail/compose", load: () => import("../features/mail/compose/screen"), },
    { path: "/admin/mail/operations", load: () => import("../features/mail/operations/screen"), },
    { path: "/admin/mail", load: () => import("../features/mail/screen"), navigation: { group: "support", label: (labels) => labels.shell.mail() }, },
    { path: "/admin/mail/sent", load: () => import("../features/mail/sent/screen"), },
    { path: "/admin/notifications/:notificationId", load: () => import("../features/notifications/[notificationId]/screen"), },
    { path: "/admin/notifications", load: () => import("../features/notifications/screen"), navigation: { group: "support", label: (labels) => labels.shell.notifications() }, },
  ],
};

/** @aiPurpose Supply existing discovery management tasks as one selectable Admin contribution. @aiUsage Select this value in the application Admin composition. */
export const discoveryAdminFeature: AdminFeatureContribution = {
  key: "discovery",
  screens: [
    { path: "/admin/analytics", load: () => import("../features/analytics/screen"), navigation: { group: "content", label: (labels) => labels.shell.analytics() }, },
    { path: "/admin/seo/checks", load: () => import("../features/seo/checks/screen"), navigation: { group: "content", label: (labels) => labels.seo.checks() }, },
    { path: "/admin/seo", load: () => import("../features/seo/screen"), navigation: { group: "content", label: (labels) => `${labels.shell.seo()} · ${labels.seo.overview()}` }, },
    { path: "/admin/seo/pages/detail", load: () => import("../features/seo/pages/detail/screen"), },
    { path: "/admin/seo/pages", load: () => import("../features/seo/pages/screen"), navigation: { group: "content", label: (labels) => labels.seo.pages() }, },
    { path: "/admin/seo/sitemap", load: () => import("../features/seo/sitemap/screen"), navigation: { group: "content", label: (labels) => labels.seo.sitemap() }, },
  ],
};

/** @aiPurpose Supply existing platform management tasks as one selectable Admin contribution. @aiUsage Select this value in the application Admin composition. */
export const platformAdminFeature: AdminFeatureContribution = {
  key: "platform",
  screens: [
    { path: "/admin/api", load: () => import("../features/api/screen"), navigation: { group: "platform", label: (labels) => labels.shell.internalApi() }, },
    { path: "/admin/api-keys", load: () => import("../features/api-keys/screen"), navigation: { group: "platform", label: (labels) => labels.keys.title() }, },
    { path: "/admin/config", load: () => import("../features/config/screen"), navigation: { group: "platform", label: (labels) => labels.shell.config() }, },
    { path: "/admin/database", load: () => import("../features/database/screen"), navigation: { group: "platform", label: (labels) => labels.shell.database() }, },
    { path: "/admin/debug", load: () => import("../features/debug/screen"), },
    { path: "/admin/jobs", load: () => import("../features/jobs/screen"), navigation: { group: "platform", label: (labels) => labels.shell.jobs() }, },
    { path: "/admin/oauth-apps", load: () => import("../features/oauth-apps/screen"), navigation: { group: "platform", label: (labels) => labels.shell.oauthApps() }, },
    { path: "/admin/resources", load: () => import("../features/resources/screen"), navigation: { group: "platform", label: (labels) => labels.shell.externalResources() }, },
    { path: "/admin/system", load: () => import("../features/system/screen"), navigation: { group: "platform", label: (labels) => labels.shell.system() }, },
  ],
};

