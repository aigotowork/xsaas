import type { Locale } from "@xsaas/app/config/i18n/config.ts";
import type { ContentRead } from "../contracts";
import type { PageFacts } from "@xsaas/saas-server/modules/seo/pages/contracts.ts";
import type { CmsIconBodyByKey, CmsNavigationNodeType } from "@xsaas/saas-server/modules/cms/model/index.ts";

export interface DocsNavigationNode {
  id: string;
  title: string;
  description?: string;
  resolvedPath: string | null;
  nodeType: CmsNavigationNodeType;
  icon?: string | null;
  iconColor?: string | null;
  children: DocsNavigationNode[];
}

export interface DocsNavigation {
  nodes: DocsNavigationNode[];
  iconBodyByKey: CmsIconBodyByKey;
  state: "ready" | "unavailable";
}

export interface DocsSearchResult {
  entryId: string;
  title: string;
  slug: string;
  seoDescription: string | null;
  resolvedPath: string;
  snippet: string;
}

export interface DocsReader {
  readNavigation(input: { locale: Locale }): Promise<DocsNavigation>;
  resolveRoute(input: { pathname: string; locale: Locale }): Promise<DocsRouteResult>;
  search(input: { query: string; limit?: number; locale: Locale }): Promise<DocsSearchResult[]>;
}

export type DocsRouteResult =
  | { kind: "root"; navigation: DocsNavigation }
  | { kind: "redirect"; pathname: string; status: Extract<PageFacts["route"], { state: "redirect" }>["status"] }
  | { kind: "not-found" }
  | { kind: "failure" }
  | {
      kind: "page";
      value: ContentRead;
      node: DocsNavigationNode;
      breadcrumbs: DocsNavigationNode[];
      previous?: DocsNavigationNode;
      next?: DocsNavigationNode;
      navigation: DocsNavigation;
    };
