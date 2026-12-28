/** @aiPurpose Resolve page SEO and real language relationships without source I/O. */
import { isLocalHostname } from "@xsaas/saas-server/contracts/policy.ts";
import { SEO_PATH_MAX_LENGTH } from "@xsaas/app/config/constants/seo.ts";
import { getOpenGraphLocales, type Locale } from "@xsaas/app/config/i18n/config.ts";
import { absoluteLocalizedUrl } from "@xsaas/i18n/absolute-localized-url.ts";

import type { PageFacts, PageKey, SocialImage } from "../pages/contracts";
import { candidateRefKey, isPublicRouteOwner, isValidPagePathname, pageKeyKey } from "../pages/identity";
import type { PageRequestVariant, SeoContext, SeoReason, SeoResolution } from "./contracts";

const EMPTY_SENSITIVE_KINDS: readonly PageFacts["kind"][] = ["listing", "tag", "author", "docs-group", "search"];

export function resolvePageSeo({ page, group, context, requestVariant }: {
  page: PageFacts;
  group: readonly PageFacts[];
  context: SeoContext;
  requestVariant?: PageRequestVariant;
}): SeoResolution {
  const pages = group.filter((member) => member !== page && !(candidateRefKey(member.candidate) === candidateRefKey(page.candidate)
    && member.route.state === page.route.state
    && (member.route.state === "unmapped" || (page.route.state !== "unmapped"
      && isValidPagePathname(member.route.key.pathname) && isValidPagePathname(page.route.key.pathname)
      && pageKeyKey(member.route.key) === pageKeyKey(page.route.key)))));
  pages.push(page);
  const index = buildIndex({ pages, context });
  const members = pages.filter((member) => member.translationGroupId === page.translationGroupId)
    .map((member) => resolveBase({ page: member, index }));
  const resolution = requestVariant ? resolveBase({ page, index, requestVariant }) : members[members.length - 1];
  return withLanguages({ page, resolution, members, index });
}

export function resolveDirectorySeo({ pages, context }: {
  pages: readonly PageFacts[];
  context: SeoContext;
}): readonly SeoResolution[] {
  const index = buildIndex({ pages, context });
  const resolutions = pages.map((page) => resolveBase({ page, index }));
  const groups = new Map<string, SeoResolution[]>();
  pages.forEach((page, position) => {
    if (!resolutions[position].indexable) {
      return;
    }
    const group = groups.get(page.translationGroupId) ?? [];
    group.push(resolutions[position]);
    groups.set(page.translationGroupId, group);
  });
  return pages.map((page, position) => withLanguages({
    page, resolution: resolutions[position], members: groups.get(page.translationGroupId) ?? [], index,
  }));
}

function buildIndex({ pages, context }: { pages: readonly PageFacts[]; context: SeoContext }): PolicyIndex {
  const index: PolicyIndex = {
    context,
    siteUrl: validHttpUrl(context.canonicalSiteUrl),
    sources: new Map(context.sources.map((source) => [source.sourceId, source.enabled])),
    locales: new Set(context.enabledLocales),
    collections: new Map(context.collections.map((collection) => [collection.collection, collection])),
    conflicted: new Set(context.conflictedKeys.filter((key) => isValidPagePathname(key.pathname)).map(pageKeyKey)),
    routes: new Map(),
    languageConflicts: new Set(),
  };
  if (index.siteUrl && (index.siteUrl.search || (context.environment === "production"
    && index.siteUrl.protocol !== "https:" && !isLocalHostname(index.siteUrl.hostname)))) {
    index.siteUrl = undefined;
  }
  const languageOwners = indexRouteOwners({ pages, index });
  for (const owners of languageOwners.values()) {
    if (owners.length > 1) {
      for (const owner of owners) {
        index.languageConflicts.add(candidateRefKey(owner.candidate));
      }
    }
  }
  return index;
}

function indexRouteOwners({ pages, index }: { pages: readonly PageFacts[]; index: PolicyIndex }): Map<string, PageFacts[]> {
  const languageOwners = new Map<string, PageFacts[]>();
  for (const page of pages) {
    if (!isPublicRouteOwner({ page, sourceEnabled: index.sources.get(page.candidate.source.sourceId) === true, enabledLocales: index.locales })
      || page.route.state !== "served") {
      continue;
    }
    const url = pageUrl({ key: page.route.key, index });
    if (url) {
      const key = urlIdentity(url);
      const owners = index.routes.get(key) ?? [];
      owners.push(page);
      index.routes.set(key, owners);
    }
    const languageKey = JSON.stringify([page.translationGroupId, page.route.key.locale]);
    const languageMembers = languageOwners.get(languageKey) ?? [];
    languageMembers.push(page);
    languageOwners.set(languageKey, languageMembers);
  }
  return languageOwners;
}

function resolveBase({ page, index, requestVariant }: {
  page: PageFacts;
  index: PolicyIndex;
  requestVariant?: PageRequestVariant;
}): SeoResolution {
  const key = page.route.state === "unmapped" ? undefined : page.route.key;
  const self = key ? pageUrl({ key, index }) : undefined;
  const issues: SeoResolution["issues"][number][] = [];
  const indexReasons = indexRestrictions({ page, index, self, requestVariant });
  const routeConflict = hasRouteConflict({ page, index, self });
  const languageConflict = hasLanguageConflict({ page, index });
  if (routeConflict) {
    issues.push({ code: "route.owner_conflict", severity: "error" });
  }
  if (languageConflict) {
    issues.push({ code: "language.group_conflict", severity: "error" });
  }
  if (!index.siteUrl || (key && !self)) {
    issues.push({ code: "url.invalid", severity: "error" });
  }
  const canonical = resolveCanonical({
    page, index, self, requestVariant,
    routeBlocked: routeConflict || languageConflict || hasInvalidPagination(page),
  });
  if (canonical.invalid) {
    indexReasons.push({ code: "canonical.invalid", origin: "page" });
    issues.push({ code: "url.invalid", severity: "error" });
  } else if (canonical.url && self && urlIdentity(canonical.url) !== urlIdentity(self)) {
    indexReasons.push({ code: "canonical.other", origin: "page" });
  }
  indexReasons.push(...pageRestrictions({ page, index, requestVariant }));
  const indexable = indexReasons.length === 0;
  const sitemapReasons = sitemapRestrictions({ page, index, indexReasons });
  const copy = resolveCopy({ page, context: index.context, issues });
  return {
    candidate: page.candidate, key, ...copy,
    canonical: canonical.url, languages: {}, indexable,
    includeInSitemap: sitemapReasons.length === 0,
    indexReasons: indexable ? [{ code: "eligible", origin: "page" }] : indexReasons,
    sitemapReasons: sitemapReasons.length ? sitemapReasons : [{ code: "sitemap.included", origin: "page" }],
    robots: { index: indexReasons.every((reason) => reason.code === "canonical.other"), follow: true },
    ...resolvePresentation({ page, index, self, canonical: canonical.url, copy, issues }),
    issues,
  };
}

function pageRestrictions({ page, index, requestVariant }: {
  page: PageFacts; index: PolicyIndex; requestVariant?: PageRequestVariant;
}): SeoReason[] {
  const reasons: SeoReason[] = [];
  if (index.collections.get(page.collection)?.indexing === "deny") {
    reasons.push({ code: "collection.noindex", origin: "collection" });
  }
  if (page.seo.indexing === "deny") {
    reasons.push({ code: "policy.noindex", origin: "page" });
  }
  if (hasEmptyCollectionContent(page)) {
    reasons.push({ code: "content.empty", origin: "kind" });
  }
  if (page.kind === "search" || requestVariant) {
    reasons.push({ code: "query.variant", origin: "route" });
  }
  return reasons;
}

function sitemapRestrictions({ page, index, indexReasons }: {
  page: PageFacts; index: PolicyIndex; indexReasons: readonly SeoReason[];
}): SeoReason[] {
  const sitemapReasons = [...indexReasons];
  if (index.collections.get(page.collection)?.sitemap === "exclude") {
    sitemapReasons.push({ code: "collection.sitemap_exclude", origin: "collection" });
  }
  if (page.seo.sitemap === "exclude") {
    sitemapReasons.push({ code: "policy.sitemap_exclude", origin: "page" });
  }
  if (page.kind === "search" || page.kind === "application") {
    sitemapReasons.push({ code: "kind.sitemap_exclude", origin: "kind" });
  }
  if (page.pagination && page.pagination.page > 1) {
    sitemapReasons.push({ code: "pagination.not_first", origin: "kind" });
  }
  return sitemapReasons;
}

function resolveCopy({ page, context, issues }: {
  page: PageFacts; context: SeoContext; issues: SeoResolution["issues"][number][];
}): Pick<SeoResolution, "title" | "documentTitle" | "description"> {
  const title = page.seo.title?.trim() || page.title.trim() || context.defaults.title;
  const description = page.seo.description?.trim() || page.description?.trim() || context.defaults.description?.trim() || undefined;
  if (!page.seo.title?.trim() && !page.title.trim()) {
    issues.push({ code: "metadata.title_missing", severity: "warning" });
  }
  if (!description) {
    issues.push({ code: "metadata.description_missing", severity: "warning" });
  }
  return { title, documentTitle: context.defaults.titleTemplate.replaceAll("%s", () => title), description };
}

function resolvePresentation({ page, index, self, canonical, copy, issues }: {
  page: PageFacts; index: PolicyIndex; self?: string; canonical?: string;
  copy: Pick<SeoResolution, "title" | "description">; issues: SeoResolution["issues"][number][];
}): Pick<SeoResolution, "social" | "openGraph" | "twitterCreator" | "markdownAlternate" | "lastModified" | "contentLocale"> {
  const { context } = index;
  const image = resolveImage({ page, context, issues });
  const publishedAt = trustedDate({ value: page.publishedAt, context, issues });
  const modifiedAt = trustedDate({ value: page.modified?.at, context, issues });
  const contentLocale = page.route.state === "served" ? page.route.contentLocale : page.candidate.contentLocale;
  const markdownUrl = page.markdown && page.route.state === "served" && self
    ? pageUrl({ key: { pathname: page.markdown.pathname, locale: page.route.key.locale }, index }) : undefined;
  if (page.markdown && !markdownUrl) {
    issues.push({ code: "markdown.alternate_invalid", severity: "warning" });
  }
  return {
    contentLocale,
    social: { title: copy.title, description: copy.description, url: canonical, image },
    openGraph: {
      type: page.kind === "article" || page.kind === "docs-article" ? "article" : "website",
      siteName: context.defaults.siteName, locale: getOpenGraphLocales(contentLocale).locale,
      localeAlternates: [], publishedAt, modifiedAt,
    },
    twitterCreator: context.defaults.twitterCreator,
    markdownAlternate: markdownUrl ? { url: markdownUrl, contentType: "text/markdown" } : undefined,
    lastModified: modifiedAt,
  };
}

function indexRestrictions({ page, index, self, requestVariant }: {
  page: PageFacts; index: PolicyIndex; self?: string; requestVariant?: PageRequestVariant;
}): SeoReason[] {
  const { context } = index;
  const reasons: SeoReason[] = [];
  if (context.environment !== "production" || !context.productionIndexingEnabled) {
    reasons.push({ code: "environment.noindex", origin: "environment" });
  }
  if (index.sources.get(page.candidate.source.sourceId) !== true) {
    reasons.push({ code: "source.disabled", origin: "source" });
  }
  const key = page.route.state === "unmapped" ? undefined : page.route.key;
  if (!index.locales.has(page.candidate.contentLocale) || (key && !index.locales.has(key.locale))) {
    reasons.push({ code: "locale.disabled", origin: "source" });
  }
  if (hasRouteConflict({ page, index, self }) || hasLanguageConflict({ page, index })) {
    reasons.push({ code: "source.conflict", origin: "source" });
  }
  if (page.publication.state !== "published") {
    reasons.push({ code: `publication.${page.publication.state}`, origin: "page" });
  }
  if (page.access !== "public") {
    reasons.push({ code: "access.restricted", origin: "page" });
  }
  reasons.push(...routeRestrictions({ page, index, self, requestVariant }));
  return reasons;
}

function routeRestrictions({ page, index, self, requestVariant }: {
  page: PageFacts; index: PolicyIndex; self?: string; requestVariant?: PageRequestVariant;
}): SeoReason[] {
  const reasons: SeoReason[] = [];
  const key = page.route.state === "unmapped" ? undefined : page.route.key;
  switch (page.route.state) {
    case "unmapped":
      reasons.push({ code: "route.unmapped", origin: "route" });
      break;
    case "redirect":
      reasons.push({ code: "route.redirect", origin: "route" });
      break;
    case "not-found":
      reasons.push({ code: "route.not_found", origin: "route" });
      break;
    case "served":
      if (page.route.rendition === "fallback") {
        reasons.push({ code: "translation.fallback", origin: "route" });
      }
      break;
  }
  if (hasInvalidPagination(page)) {
    reasons.push({ code: "route.not_found", origin: "route" });
  }
  if (requestVariant?.kind === "redirect" && page.route.state !== "redirect") {
    reasons.push({ code: "route.redirect", origin: "route" });
  }
  if (!index.siteUrl || (key && !self)) {
    reasons.push({ code: "canonical.invalid", origin: "page" });
  }
  return reasons;
}

function resolveCanonical({ page, index, self, requestVariant, routeBlocked }: {
  page: PageFacts; index: PolicyIndex; self?: string; requestVariant?: PageRequestVariant; routeBlocked: boolean;
}): { url?: string; invalid?: boolean } {
  if (!self || routeBlocked || page.route.state !== "served"
    || page.publication.state !== "published" || page.access !== "public") {
    return {};
  }
  if (requestVariant?.kind === "distinct-results" || requestVariant?.kind === "redirect") {
    return {};
  }
  const selected = selectCanonicalUrl({ page, index, self, requestVariant });
  if (!selected.url) {
    return selected;
  }
  const url = selected.url;
  if (urlIdentity(url) === urlIdentity(self)) {
    return { url: self };
  }
  if (new URL(url).origin === index.siteUrl?.origin) {
    return resolveInternalCanonical({ page, index, url });
  }
  return { url };
}

function selectCanonicalUrl({ page, index, self, requestVariant }: {
  page: PageFacts; index: PolicyIndex; self: string; requestVariant?: PageRequestVariant;
}): { url?: string; invalid?: boolean } {
  let url = self;
  if (requestVariant?.kind === "equivalent") {
    const target = pageUrl({ key: requestVariant.canonical, index });
    if (!target) {
      return { invalid: true };
    }
    url = target;
  } else if (page.route.state === "served" && page.route.rendition === "fallback") {
    const target = pageUrl({ key: page.route.fallbackTarget, index });
    if (!target || page.route.fallbackTarget.locale !== page.route.contentLocale) {
      return { invalid: true };
    }
    url = target;
  } else if (page.seo.canonical) {
    const override = validHttpUrl(page.seo.canonical.url);
    if (!override || !page.seo.canonical.reason.trim()) {
      return { invalid: true };
    }
    url = override.href;
  } else if (page.kind === "search") {
    return {};
  }
  return { url };
}

function resolveInternalCanonical({ page, index, url }: {
  page: PageFacts; index: PolicyIndex; url: string;
}): { url?: string; invalid?: boolean } {
  const targets = index.routes.get(urlIdentity(url));
  if (targets?.length !== 1 || !validCanonicalTarget({ page: targets[0], index })) {
    return { invalid: true };
  }
  const target = targets[0];
  if (hasEmptyCollectionContent(target)) {
    // A readable, empty group is noindex; its fallback has no canonical destination.
    return page.route.state === "served" && page.route.rendition === "fallback" && page.kind === "docs-group"
      && target.kind === "docs-group" && page.translationGroupId === target.translationGroupId ? {} : { invalid: true };
  }
  if (page.route.state === "served" && page.route.rendition === "real" && target.translationGroupId === page.translationGroupId
    && target.route.state === "served" && target.route.key.locale !== page.route.key.locale) {
    return { invalid: true };
  }
  return { url };
}

function validCanonicalTarget({ page, index }: { page: PageFacts; index: PolicyIndex }): boolean {
  if (page.route.state !== "served" || page.route.rendition !== "real" || page.publication.state !== "published"
    || page.access !== "public" || page.seo.indexing === "deny" || index.collections.get(page.collection)?.indexing === "deny"
    || index.sources.get(page.candidate.source.sourceId) !== true || !index.locales.has(page.route.key.locale)
    || hasLanguageMismatch(page) || index.languageConflicts.has(candidateRefKey(page.candidate))
    || index.conflicted.has(pageKeyKey(page.route.key)) || hasInvalidPagination(page)
    || page.kind === "search") {
    return false;
  }
  const self = pageUrl({ key: page.route.key, index });
  const override = page.seo.canonical ? validHttpUrl(page.seo.canonical.url)?.href : self;
  return Boolean(self && override && urlIdentity(self) === urlIdentity(override));
}

function withLanguages({ page, resolution, members, index }: {
  page: PageFacts; resolution: SeoResolution; members: readonly SeoResolution[]; index: PolicyIndex;
}): SeoResolution {
  if (index.locales.size < 2 || resolution.issues.some((issue) => issue.severity === "error")
    || (!resolution.indexable && !(page.route.state === "served" && page.route.rendition === "fallback"
      && resolution.indexReasons.every((reason) => reason.code === "translation.fallback" || reason.code === "canonical.other")))) {
    return resolution;
  }
  const languages: Record<string, string> = {};
  for (const member of members) {
    if (member.indexable && member.canonical && member.key && member.key.locale === member.contentLocale) {
      languages[member.key.locale] = member.canonical;
    }
  }
  const defaultUrl = languages[index.context.defaultLocale];
  if (defaultUrl) {
    languages["x-default"] = defaultUrl;
  }
  const localeAlternates = Object.keys(languages)
    .filter((locale) => locale !== "x-default" && locale !== resolution.contentLocale)
    .map((locale) => getOpenGraphLocales(locale as Locale).locale);
  return { ...resolution, languages, openGraph: { ...resolution.openGraph, localeAlternates } };
}

function hasLanguageMismatch(page: PageFacts): boolean {
  return page.route.state === "served" && (page.route.contentLocale !== page.candidate.contentLocale
    || (page.route.rendition === "real" && page.route.key.locale !== page.route.contentLocale));
}

function hasRouteConflict({ page, index, self }: { page: PageFacts; index: PolicyIndex; self?: string }): boolean {
  const key = page.route.state === "unmapped" ? undefined : page.route.key;
  return Boolean(key && isValidPagePathname(key.pathname) && index.conflicted.has(pageKeyKey(key)))
    || Boolean(self && (index.routes.get(urlIdentity(self))?.length ?? 0) > 1);
}

function hasLanguageConflict({ page, index }: { page: PageFacts; index: PolicyIndex }): boolean {
  return index.languageConflicts.has(candidateRefKey(page.candidate)) || hasLanguageMismatch(page);
}

function hasInvalidPagination(page: PageFacts): boolean {
  return Boolean(page.pagination && (!Number.isSafeInteger(page.pagination.page) || page.pagination.page < 1
    || !Number.isSafeInteger(page.pagination.totalPages) || page.pagination.page > page.pagination.totalPages));
}

function hasEmptyCollectionContent(page: PageFacts): boolean {
  return page.contentPresence === "empty" && EMPTY_SENSITIVE_KINDS.includes(page.kind);
}

function pageUrl({ key, index }: { key: PageKey; index: PolicyIndex }): string | undefined {
  if (!index.siteUrl || !isValidPagePathname(key.pathname)) {
    return undefined;
  }
  return validHttpUrl(absoluteLocalizedUrl({ pathname: key.pathname, locale: key.locale, baseUrl: index.siteUrl.href }))?.href;
}

function validHttpUrl(value: string): URL | undefined {
  if (value.length > SEO_PATH_MAX_LENGTH || !/^https?:\/\//iu.test(value) || /[#\\\u0000-\u0020]/u.test(value)) {
    return undefined;
  }
  try {
    const url = new URL(value);
    if ((url.protocol !== "https:" && url.protocol !== "http:") || url.username || url.password || url.hash) {
      return undefined;
    }
    if (/[\u0000-\u001f\u007f]/u.test(decodeURIComponent(url.pathname))) {
      return undefined;
    }
    return url;
  } catch {
    return undefined;
  }
}

function urlIdentity(value: string): string {
  const url = new URL(value);
  return JSON.stringify([url.origin, decodeURIComponent(url.pathname), url.search]);
}

function resolveImage({ page, context, issues }: {
  page: PageFacts; context: SeoContext; issues: SeoResolution["issues"][number][];
}): SocialImage | undefined {
  for (const image of [page.seo.socialImage, page.image, context.defaults.socialImage]) {
    if (!image) {
      continue;
    }
    const url = validHttpUrl(image.url);
    if (url && (image.width === undefined || (Number.isFinite(image.width) && image.width > 0))
      && (image.height === undefined || (Number.isFinite(image.height) && image.height > 0))) {
      return { ...image, url: url.href };
    }
    if (!issues.some((issue) => issue.code === "social.image_invalid")) {
      issues.push({ code: "social.image_invalid", severity: "warning" });
    }
  }
  return undefined;
}

function trustedDate({ value, context, issues }: {
  value?: string; context: SeoContext; issues: SeoResolution["issues"][number][];
}): string | undefined {
  if (value === undefined) {
    return undefined;
  }
  const timestamp = Date.parse(value);
  if (/^\d{4}-\d{2}-\d{2}(?:T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z)?$/u.test(value)
    && Number.isFinite(timestamp) && timestamp <= Date.parse(context.evaluatedAt)
    && new Date(timestamp).toISOString().startsWith(value.slice(0, 10))) {
    return new Date(timestamp).toISOString();
  }
  if (!issues.some((issue) => issue.code === "dates.untrusted")) {
    issues.push({ code: "dates.untrusted", severity: "warning" });
  }
  return undefined;
}

interface PolicyIndex {
  context: SeoContext;
  siteUrl?: URL;
  sources: Map<string, boolean>;
  locales: Set<Locale>;
  collections: Map<string, SeoContext["collections"][number]>;
  conflicted: Set<string>;
  routes: Map<string, PageFacts[]>;
  languageConflicts: Set<string>;
}
