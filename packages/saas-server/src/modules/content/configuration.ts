/** @aiPurpose Validate content source topology without reading providers or build artifacts. */
import { INDEXED_DOCS_ROUTES } from "@xsaas/app/config/constants/public-site/docs-routes.ts";
import { SEO_MAX_SOURCES } from "@xsaas/app/config/constants/seo.ts";
import { isValidPagePathname } from "../seo/identity/index.ts";
import type { ContentCollection, ContentConfig, ContentSourceConfig } from "./contracts";

/** @aiPurpose Report source conflicts in configuration order. @aiUsage Validate before any provider reads. */
export function validateContentConfig({ config, cmsEnabled }: { config: ContentConfig; cmsEnabled: boolean }): readonly string[] {
  const errors: string[] = [];
  const ids = new Set<string>(["code", "blog-derived", "docs-derived"]);
  let count = 0;
  for (const [collection, value] of Object.entries(config.collections)) {
    count += value.sources.length;
    errors.push(...collectionConfigurationErrors({ collection, value, cmsEnabled, ids }));
  }
  if (count + 2 > SEO_MAX_SOURCES) {
    errors.push("sources:limit-exceeded");
  }
  return errors;
}

function collectionConfigurationErrors({ collection, value, cmsEnabled, ids }: {
  collection: string; value: ContentConfig["collections"][ContentCollection]; cmsEnabled: boolean; ids: Set<string>;
}): string[] {
  const errors: string[] = [];
  if (value.sources.filter((source) => source.kind === "cms").length > 1) {
    errors.push(`collection:${collection}:multiple-cms-readers`);
  }
  for (const source of value.sources) {
    errors.push(...sourceConfigurationErrors({ source, collection, enabled: value.enabled, cmsEnabled, ids }));
    ids.add(source.id);
  }
  for (let index = 0; index < value.sources.length; index++) {
    for (const other of value.sources.slice(index + 1)) {
      const source = value.sources[index];
      if (sourcePartitionsOverlap({ collection, source, other })) {
        errors.push(`source:${source.id}:${other.id}:overlapping-partitions`);
      }
    }
  }
  return errors;
}

function sourcePartitionsOverlap({ collection, source, other }: {
  collection: string; source: ContentSourceConfig; other: ContentSourceConfig;
}): boolean {
  const a = collection === "docs" ? source.mount ?? "/docs" : source.slugPrefix ?? "";
  const b = collection === "docs" ? other.mount ?? "/docs" : other.slugPrefix ?? "";
  return collection === "docs"
    ? a === b || a.startsWith(`${b}/`) || b.startsWith(`${a}/`)
    : a.startsWith(b) || b.startsWith(a);
}

/** @aiPurpose Check canonical paths against the selected partition and reserved routes. @aiUsage Apply equally to content and aliases. */
export function isContentPathAllowed({ collection, source, pathname }: { collection: ContentCollection; source: ContentSourceConfig; pathname: string }): boolean {
  if (!isValidPagePathname(pathname)) {
    return false;
  }
  if (collection === "blog") {
    const match = /^\/blog\/([^/]+)$/.exec(pathname);
    return !!match && !["tags", "authors"].includes(match[1]) && !/^\d+$/.test(match[1]) && match[1].startsWith(source.slugPrefix ?? "");
  }
  const mount = source.mount ?? "/docs";
  return pathname.startsWith(`${mount}/`) && !INDEXED_DOCS_ROUTES.some((route) => pathname === route.pathname || pathname.startsWith(`${route.pathname}/`));
}

function sourceConfigurationErrors({ source, collection, enabled, cmsEnabled, ids }: {
  source: ContentSourceConfig; collection: string; enabled: boolean; cmsEnabled: boolean; ids: ReadonlySet<string>;
}): string[] {
  const errors: string[] = [];
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(source.id) || source.id.length > 100 || ids.has(source.id)) {
    errors.push(`source:${source.id}:invalid-id`);
  }
  if (enabled && source.kind === "cms" && !cmsEnabled) {
    errors.push(`source:${source.id}:cms-disabled`);
  }
  errors.push(...sourcePathConfigurationErrors({ source, collection }));
  return errors;
}

function sourcePathConfigurationErrors({ source, collection }: { source: ContentSourceConfig; collection: string }): string[] {
  const errors: string[] = [];
  if (source.kind === "mdx" && !isValidContentRoot(source.root)) {
    errors.push(`source:${source.id}:invalid-root`);
  }
  const mount = source.mount ?? "/docs";
  if (collection === "docs" && (!isValidPagePathname(mount) || !(mount === "/docs" || mount.startsWith("/docs/")))) {
    errors.push(`source:${source.id}:invalid-mount`);
  }
  if (collection === "blog" && source.slugPrefix !== undefined && (!/^[a-z0-9][a-z0-9-]*$/.test(source.slugPrefix) || source.slugPrefix.length > 200)) {
    errors.push(`source:${source.id}:invalid-prefix`);
  }
  return errors;
}

function isValidContentRoot(root: string | undefined): boolean {
  return !!root && root.length <= 2048 && root.startsWith("content/") && !/(?:^|\/)\.{1,2}(?:\/|$)|[\\\u0000]/u.test(root);
}
