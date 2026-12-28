import "server-only";

import { CMS_SEO_DESCRIPTION_MAX_LENGTH, CMS_TITLE_MAX_LENGTH } from "@xsaas/app/config/constants.ts";
import { INDEXED_DOCS_ROUTES } from "@xsaas/app/config/constants/public-site/docs-routes.ts";
import { STATIC_PUBLIC_ROUTES } from "@xsaas/app/config/constants/public-site/public-routes.ts";
import { DEFAULT_LOCALE, ENABLED_LOCALES, type Locale } from "@xsaas/app/config/i18n/config.ts";
import { getStaticMetadata, type StaticMetadataNamespace } from "@xsaas/i18n/translator.ts";
import { walkOperations } from "@xsaas/saas-server/runtime/operation/openapi-walk.ts";
import { apiOperationPathname, isApiOperationPathname } from "@xsaas/saas-server/runtime/operation/reference-paths.ts";
import type { PageFacts, PageSeoOverrides } from "@xsaas/saas-server/modules/seo/pages/contracts.ts";
import { mapInBatches } from "@xsaas/saas-server/runtime/utils/async/map-in-batches.ts";
import { lazyValue } from "@xsaas/saas-server/runtime/utils/lazy-value.ts";

// Generic page metadata must not import the OpenAPI document until an API detail or directory read.
const getApiOperationRoutes = lazyValue(async (): Promise<DeclaredCodeRoute[]> => {
  const { apiDocument } = await import("@xsaas/saas-server/runtime/http/openapi/document.ts");
  return [...walkOperations(apiDocument())].flatMap(({ operation }) => {
    if (!operation.operationId) {
      return [];
    }
    const summary = operation.summary || operation.operationId;
    // OpenAPI descriptions are full documentation; page metadata has a separate bounded contract.
    return [{
      pathname: apiOperationPathname(operation.operationId), collection: "code-docs",
      metadata: { title: summary.slice(0, CMS_TITLE_MAX_LENGTH), description: summary.slice(0, CMS_SEO_DESCRIPTION_MAX_LENGTH) },
    }];
  });
});

export async function collectCodePageFacts(): Promise<readonly PageFacts[]> {
  const routes = [...declaredCodeRoutes(), ...await getApiOperationRoutes()];
  const pages = await mapInBatches({ items: routes, batchSize: 4, fn: async (route) => {
    const result = await codeRouteFacts({ route, locale: DEFAULT_LOCALE });
    return result?.group ?? [];
  } });
  return pages.flat();
}

export async function readCodePageFacts({ pathname, locale }: { pathname: string; locale: Locale }): Promise<{ page: PageFacts; group: readonly PageFacts[] } | null> {
  const route = declaredCodeRoutes().find((item) => item.pathname === pathname)
    ?? (isApiOperationPathname(pathname) ? (await getApiOperationRoutes()).find((item) => item.pathname === pathname) : undefined);
  return route ? codeRouteFacts({ route, locale }) : null;
}

async function codeRouteFacts({ route, locale }: { route: DeclaredCodeRoute; locale: Locale }): Promise<{ page: PageFacts; group: readonly PageFacts[] } | null> {
  const { pathname } = route;
  if (!ENABLED_LOCALES.includes(locale)) {
    return null;
  }
  const group = await Promise.all(ENABLED_LOCALES.map(async (contentLocale): Promise<PageFacts> => {
    const metadata = "metadata" in route ? route.metadata : await getStaticMetadata({ locale: contentLocale, namespace: route.metaNamespace });
    return {
      candidate: { source: { kind: "code", sourceId: "code", recordId: route.pathname }, contentLocale },
      translationGroupId: `code:${route.pathname}`, collection: route.collection, kind: "static",
      publication: { state: "published" }, access: "public",
      route: { state: "served", key: { pathname, locale: contentLocale }, contentLocale, rendition: "real" },
      title: metadata.title, description: metadata.description, contentPresence: "present", seo: route.seo ?? {},
      markdown: pathname === "/docs" ? undefined : { pathname: `${pathname === "/" ? "/index" : pathname}.md` },
    };
  }));
  const page = group.find((item) => item.candidate.contentLocale === locale);
  return page ? { page, group } : null;
}

function declaredCodeRoutes(): readonly DeclaredCodeRoute[] {
  return [
    ...STATIC_PUBLIC_ROUTES.map((route) => ({ ...route, collection: "pages" })),
    ...INDEXED_DOCS_ROUTES.map((route) => ({ ...route, collection: "code-docs" })),
    { pathname: "/docs", metaNamespace: "Client.Docs.meta", collection: "code-docs" },
  ];
}

interface CodeRouteBase {
  pathname: string;
  collection: string;
  seo?: PageSeoOverrides;
}

type DeclaredCodeRoute = CodeRouteBase & ({ metaNamespace: StaticMetadataNamespace } | { metadata: { title: string; description: string } });
