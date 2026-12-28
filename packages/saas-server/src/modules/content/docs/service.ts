/** @aiPurpose Resolve Docs navigation, bodies, fallbacks and redirects from one shared content basis. */
import "server-only";

import { clientDocsNavigationMessages } from "@xsaas/app/generated/i18n/messages.ts";

import { cache } from "react";
import { INDEXED_DOCS_ROUTES } from "@xsaas/app/config/constants/public-site/docs-routes.ts";
import { DEFAULT_LOCALE, type Locale } from "@xsaas/app/config/i18n/config.ts";
import { getMessages } from "@xsaas/i18n/translator.ts";
import { isContentPathAllowed } from "../configuration";
import type { ContentConfig, ContentInventory, ContentService, ContentPathResult, ContentRead } from "../contracts";
import type { ContentCmsGateway } from "../ports";
import { selectCollectionResult } from "../service";
import type { DocsNavigation, DocsNavigationNode, DocsReader, DocsRouteResult } from "./contracts";
import { fileDocsNavigation, flattenDocsNavigation, selectDocsPosition } from "./navigation";

/** @aiPurpose Create a Docs reader sharing one inventory across navigation and route decisions. @aiUsage Inject content, CMS and search capabilities. */
export function createDocsReader({ content, config: contentConfig, cmsEnabled: CMS_ENABLED, cms, search }: {
  content: ContentService; config: ContentConfig; cmsEnabled: boolean; cms: ContentCmsGateway; search: DocsReader["search"];
}): DocsReader {

  const readDocsNavigation = cache(async (locale: Locale): Promise<DocsNavigation> => {
    const basis = await readDocsBasis(locale);
    return basis.navigation;
  });

  async function resolveDocsRoute({ pathname, locale }: { pathname: string; locale: Locale }): Promise<DocsRouteResult> {
    return resolveDocsRouteOnce(pathname, locale);
  }

  const resolveDocsRouteOnce = cache(async (pathname: string, locale: Locale): Promise<DocsRouteResult> => {
    const basis = await readDocsBasis(locale);
    const { navigation } = basis;
    if (pathname === "/docs") {
      return { kind: "root", navigation };
    }
    if (navigation.state === "unavailable" || !basis.inventory) {
      return { kind: "failure" };
    }
    const reading = await readDocsRouteContent({ pathname, locale, inventory: basis.inventory, navigation });
    if (!reading) {
      return { kind: "failure" };
    }
    const { result, node, navigation: readingNavigation } = reading;
    if (result.kind === "found") {
      return presentDocsPage({ value: result.value, node, navigation: readingNavigation, pathname, locale });
    }
    if (result.kind !== "not-found" && result.kind !== "disabled") {
      return { kind: "failure" };
    }
    if (basis.cmsSource && isContentPathAllowed({ collection: "docs", source: basis.cmsSource, pathname })) {
      const redirect = await cms.findDocsRedirect({ pathname });
      if (redirect) {
        const status = redirect.statusCode;
        if (!isDocsRedirectStatus(status)) {
          return { kind: "failure" };
        }
        return { kind: "redirect", pathname: redirect.toPath, status };
      }
    }
    return { kind: "not-found" };
  });

  async function readDocsRouteContent({ pathname, locale, inventory, navigation }: {
    pathname: string; locale: Locale; inventory: ContentInventory; navigation: DocsNavigation;
  }): Promise<DocsRouteReading | null> {
    let readingNavigation = navigation;
    let node = flattenDocsNavigation(navigation.nodes).find((item) => item.resolvedPath === pathname);
    let result = await readDocsContent({ pathname, locale, inventory, node });

    if (result.kind !== "not-found" || locale === DEFAULT_LOCALE) {
      return { result, node, navigation: readingNavigation };
    }
    const fallback = await readDocsContent({ pathname, locale: DEFAULT_LOCALE, inventory, node });
    if (fallback.kind === "found" && fallback.value.facts.route.state === "served") {
      const route = fallback.value.facts.route;
      const fallbackBasis = await projectDocsBasis({ inventory, locale: DEFAULT_LOCALE });
      if (fallbackBasis.navigation.state === "unavailable") {
        return null;
      }
      readingNavigation = fallbackBasis.navigation;
      node = flattenDocsNavigation(readingNavigation.nodes).find((item) => item.resolvedPath === pathname);
      result = { kind: "found", value: {
        ...fallback.value,
        facts: { ...fallback.value.facts, route: {
          state: "served", key: { pathname, locale }, contentLocale: route.contentLocale,
          rendition: "fallback", fallbackTarget: route.key,
        } },
      } };
    } else if (fallback.kind !== "not-found" && fallback.kind !== "disabled") {
      return null;
    }

    return { result, node, navigation: readingNavigation };
  }

  async function readDocsContent({ pathname, locale, inventory, node }: {
    pathname: string; locale: Locale; inventory: ContentInventory;
    node: DocsNavigationNode | undefined;
  }): Promise<ContentPathResult> {
    const result = await content.readByPath({ collection: "docs", pathname, locale, basis: inventory });
    if (node?.nodeType !== "group") {
      return result;
    }
    if (result.kind === "found") {
      return { kind: "conflict" };
    }
    if (result.kind !== "not-found") {
      return result;
    }
    const group = inventory.extraPages.filter((page) => page.kind === "docs-group" && page.route.state === "served" && page.route.key.pathname === pathname);
    const facts = group.find((page) => page.route.state === "served" && page.route.key.locale === locale);
    return facts ? { kind: "found", value: {
      facts, group, body: null, headings: [],
      discovery: { markdown: "unsupported", search: "disabled", llms: "include" },
    } } : result;
  }

  function isDocsRedirectStatus(status: number): status is Extract<DocsRouteResult, { kind: "redirect" }>["status"] {
    return status === 301 || status === 302 || status === 307 || status === 308;
  }

  const readDocsBasis = cache(async (locale: Locale) => {
    try {
      const inventory = await content.readCollectionBasis({ collection: "docs" });
      return await projectDocsBasis({ inventory, locale });
    } catch {
      const navigation: DocsNavigation = { nodes: [], iconBodyByKey: {}, state: "unavailable" };
      return { navigation, cmsSource: undefined, inventory: null };
    }
  });

  async function projectDocsBasis({ inventory, locale }: {
    inventory: ContentInventory; locale: Locale;
  }) {
    const config = contentConfig.collections.docs;
    const cmsSource = CMS_ENABLED && config.enabled ? config.sources.find((source) => source.kind === "cms") : undefined;
    const collection = selectCollectionResult({ config: contentConfig, collection: "docs", locale, basis: inventory });
    const items = collection.kind === "ready" ? collection.items : [];
    const raw = cmsSource ? inventory.cms.get(cmsSource.id) : undefined;
    const cms = raw && cmsSource
      ? (await import("./cms-navigation")).buildCmsDocsNavigation({ basis: raw, items, source: cmsSource, locale })
      : { nodes: [], iconBodyByKey: {} };
    const navigation: DocsNavigation = {
      nodes: [...cms.nodes, ...fileDocsNavigation(items)], iconBodyByKey: cms.iconBodyByKey,
      state: collection.kind === "failure" ? "unavailable" : "ready",
    };
    return { navigation, cmsSource, inventory };
  }

  return { readNavigation: ({ locale }) => readDocsNavigation(locale), resolveRoute: resolveDocsRoute, search };
}

async function presentDocsPage({ value, node, navigation, pathname, locale }: {
  value: ContentRead; node: DocsNavigationNode | undefined; navigation: DocsNavigation; pathname: string; locale: Locale;
}): Promise<DocsRouteResult> {
  if (value.facts.route.state === "redirect") {
    const route = value.facts.route;
    return { kind: "redirect", pathname: typeof route.target === "string" ? route.target : route.target.pathname,
      status: route.status };
  }
  if (value.facts.route.state !== "served") {
    return { kind: "not-found" };
  }
  const pageNode = node ?? {
    id: JSON.stringify(value.facts.candidate), title: value.facts.title,
    description: value.facts.description, resolvedPath: pathname, nodeType: "page" as const, children: [],
  };
  const t = await getMessages({ locale, module: clientDocsNavigationMessages });
  const codeNodes: DocsNavigationNode[] = INDEXED_DOCS_ROUTES.map((route) => ({
    id: route.id, title: t.format(route.labelKey as Parameters<typeof t.format>[0]), resolvedPath: route.pathname, nodeType: "page", children: [],
  }));
  return { kind: "page", value, node: pageNode, navigation,
    ...selectDocsPosition({ nodes: [...navigation.nodes, ...codeNodes], pathname }) };
}

interface DocsRouteReading {
  result: ContentPathResult;
  node: DocsNavigationNode | undefined;
  navigation: DocsNavigation;
}
