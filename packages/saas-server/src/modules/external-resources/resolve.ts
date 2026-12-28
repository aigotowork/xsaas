/** @aiPurpose Provide pure external-resource discovery and contextual selection without deployment globals. */
import type { ExternalResource, ExternalResourceInput, ResolveExternalResourcesInput, SelectExternalResourcesInput } from "./contracts";
import { isAnalyticsPropertyId } from "@xsaas/app/config/analytics.ts";
import { resolveCloudflareResources } from "./cloudflare";
import { defineResource, parseIdentifier } from "./directory";
import { resolveStripeResource } from "./stripe";

const PROJECT_ID = /^[a-z][a-z0-9-]{4,28}[a-z0-9]$/;
const DOMAIN_PROPERTY = /^sc-domain:(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/i;
const REPOSITORY = /^[a-z0-9](?:[a-z0-9-]{0,37}[a-z0-9])?\/[a-z0-9._-]{1,100}$/i;

/** @aiPurpose Resolve explicit safe inputs to the shared external-resource directory. @aiUsage Server adapters supply allowlisted metadata and identifiers; no feature flag hides historical resources. */
export function resolveExternalResources({ input }: ResolveExternalResourcesInput): readonly ExternalResource[] {
  return [
    ...resolveCloudflareResources(input.cloudflare),
    resolveStripeResource(input.stripe),
    ...resolveGoogleResources(input.google),
    resolveGithubResource(input.github),
  ];
}

/** @aiPurpose Select contextual shortcuts from the same resolved directory. @aiUsage Pass an already resolved list and the consuming administration area. */
export function selectExternalResources({ resources, area }: SelectExternalResourcesInput): readonly ExternalResource[] {
  return resources.filter((resource) => resource.areas.includes(area));
}

function resolveGoogleResources(google: ExternalResourceInput["google"]): ExternalResource[] {
  const propertyId = isAnalyticsPropertyId(google.analyticsPropertyId) ? google.analyticsPropertyId : null;
  const projectId = parseIdentifier({ value: google.projectId, pattern: PROJECT_ID });
  const searchProperty = validSearchProperty(google.searchConsoleProperty);
  const oauthUrl = new URL("https://console.cloud.google.com/auth/clients");
  if (projectId) {
    oauthUrl.searchParams.set("project", projectId);
  }
  const searchUrl = new URL(searchProperty ? "https://search.google.com/search-console/performance/search-analytics" : "https://search.google.com/search-console");
  if (searchProperty) {
    searchUrl.searchParams.set("resource_id", searchProperty);
  }
  return [
    defineResource({
      kind: "analytics",
      target: { name: propertyId, accountId: null, mode: null },
      actions: [{
        id: "reports",
        href: propertyId ? `https://analytics.google.com/analytics/web/#/p${encodeURIComponent(propertyId)}/reports/intelligenthome` : "https://analytics.google.com/analytics/web/",
        scope: propertyId ? "resource" : "service",
        missingKeys: propertyId ? [] : ["GOOGLE_ANALYTICS_PROPERTY_ID"],
      }],
    }),
    defineResource({
      kind: "searchConsole",
      target: { name: searchProperty, accountId: null, mode: null },
      actions: [{
        id: searchProperty ? "performance" : "overview",
        href: searchUrl.href,
        scope: searchProperty ? "resource" : "service",
        missingKeys: searchProperty ? [] : ["GOOGLE_SEARCH_CONSOLE_PROPERTY"],
      }],
    }),
    defineResource({
      kind: "googleOAuth",
      target: { name: projectId, accountId: null, mode: null },
      actions: [{
        id: "credentials",
        href: oauthUrl.href,
        scope: projectId ? "resource" : "service",
        missingKeys: projectId ? [] : ["GOOGLE_CLOUD_PROJECT_ID"],
      }],
    }),
  ];
}

function resolveGithubResource(github: ExternalResourceInput["github"]): ExternalResource {
  const parsedRepository = parseIdentifier({ value: github.repository, pattern: REPOSITORY });
  const repository = parsedRepository && ![".", ".."].includes(parsedRepository.slice(parsedRepository.indexOf("/") + 1)) ? parsedRepository : null;
  const repositoryUrl = repository ? `https://github.com/${repository.split("/").map(encodeURIComponent).join("/")}` : "https://github.com";
  return defineResource({
    kind: "github",
    target: { name: repository, accountId: null, mode: null },
    actions: [
      { id: "overview", href: repositoryUrl, scope: repository ? "resource" : "service", missingKeys: repository ? [] : ["GITHUB_REPOSITORY"] },
      { id: "actions", href: repository ? `${repositoryUrl}/actions` : repositoryUrl, scope: repository ? "resource" : "service", missingKeys: repository ? [] : ["GITHUB_REPOSITORY"] },
      { id: "settings", href: repository ? `${repositoryUrl}/settings` : repositoryUrl, scope: repository ? "resource" : "service", missingKeys: repository ? [] : ["GITHUB_REPOSITORY"] },
    ],
  });
}

function validSearchProperty(value?: string): string | null {
  if (!value || value.length > 2048 || /[\u0000-\u0020\u007f]/.test(value)) {
    return null;
  }
  if (DOMAIN_PROPERTY.test(value)) {
    return value;
  }
  try {
    const url = new URL(value);
    return (url.protocol === "https:" || url.protocol === "http:") && !url.username && !url.password && !url.hash ? value : null;
  } catch {
    return null;
  }
}
