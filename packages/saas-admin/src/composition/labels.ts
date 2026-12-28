import type { localizedCmsLabel } from "@xsaas/saas-server/modules/cms/configuration/localized-label.ts";

/** @aiPurpose Define the exact label capabilities consumed by native Admin navigation contributions. @aiUsage Bind application messages at the selected shell; composition-only consumers need no default feature catalogs. */
export interface AdminNavigationLabels {
  shell: {
    blockedEmails(): string;
    users(): string;
    workspaces(): string;
    media(): string;
    cms(): string;
    overview(): string;
    tags(): string;
    feedback(): string;
    mail(): string;
    notifications(): string;
    analytics(): string;
    seo(): string;
    internalApi(): string;
    config(): string;
    database(): string;
    jobs(): string;
    oauthApps(): string;
    externalResources(): string;
    system(): string;
  };
  billing: {
    audit(): string;
    catalog(): string;
    operations(): string;
    workbench(): string;
    workspaces(): string;
  };
  commerce: {
    fulfillments(): string;
    purchases(): string;
    subscriptions(): string;
  };
  keys: {
    title(): string;
  };
  cms: {
    format: Parameters<typeof localizedCmsLabel>[0]["translate"];
  };
  seo: {
    checks(): string;
    overview(): string;
    pages(): string;
    sitemap(): string;
  };
  promotion: {
    title(): string;
  };
}
