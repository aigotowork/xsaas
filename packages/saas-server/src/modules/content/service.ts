import "server-only";

import { cache } from "react";
import { SEO_DIRECTORY_DEADLINE_MS } from "@xsaas/app/config/constants/seo.ts";
import { ENABLED_LOCALES, isEnabledLocale, type Locale } from "@xsaas/app/config/i18n/config.ts";
import { isPublicRouteOwner, pageKeyKey } from "@xsaas/saas-server/modules/seo/identity/index.ts";
import type { ContentConfig, ContentService, ContentInventory, ContentCollection, ContentCollectionResult, ContentPathResult } from "./contracts";
import { collectContentInventory } from "./sources/inventory";
import { collectContentPageFacts } from "./directory";
import { readFileContent } from "./sources/mdx-read";
import type { ContentDependencies } from "./ports";
import { isContentPathAllowed } from "./configuration";

export function createContentService(dependencies: ContentDependencies): ContentService {
  const { config: contentConfig, now, cms, files, requireAdmin } = dependencies;

  async function listContentCollection({ collection, locale, audience = "public" }: {
    collection: ContentCollection; locale: Locale; audience?: "public" | "admin";
  }): Promise<ContentCollectionResult> {
    if (!contentConfig.collections[collection].enabled || !isEnabledLocale(locale)) {
      return { kind: "disabled" };
    }
    if (audience === "admin") {
      await requireAdmin();
    }
    const basis = await collectionInventoryOnce(collection, audience, undefined);
    return selectCollectionResult({ config: contentConfig, basis, collection, locale, audience });
  }

  async function readContentByPath({ collection, pathname, locale, basis }: {
    collection: ContentCollection; pathname: string; locale: Locale; basis?: ContentInventory;
  }): Promise<ContentPathResult> {
    return basis ? readContentFromBasis({ collection, pathname, locale, basis }) : readContentOnce(collection, pathname, locale);
  }

  async function readContentCollectionBasis({ collection }: { collection: ContentCollection }): Promise<ContentInventory> {
    return collectionInventoryOnce(collection, "public", undefined);
  }

  const collectionInventoryOnce = cache(async (collection: ContentCollection, audience: "public" | "admin", sourceId: string | undefined) =>
    collectContentInventory({ dependencies, collection, sourceId, audience, deadlineAt: now() + SEO_DIRECTORY_DEADLINE_MS })
  );

  const readContentOnce = cache(async (collection: ContentCollection, pathname: string, locale: Locale): Promise<ContentPathResult> => {
    const config = contentConfig.collections[collection];
    if (!config.enabled || !isEnabledLocale(locale)) {
      return { kind: "disabled" };
    }
    const owners = config.sources.filter((source) => isContentPathAllowed({ collection, source, pathname }));
    if (owners.length > 1) {
      return { kind: "conflict" };
    }
    const source = owners[0];
    if (!source) {
      return { kind: "not-found" };
    }
    const basis = await collectionInventoryOnce(collection, "public", source.kind === "mdx" ? source.id : undefined);
    return readContentFromBasis({ collection, pathname, locale, basis });
  });

  async function readContentFromBasis({ collection, pathname, locale, basis }: {
    collection: ContentCollection; pathname: string; locale: Locale; basis: ContentInventory;
  }): Promise<ContentPathResult> {
    const list = selectCollectionResult({ config: contentConfig, basis, collection, locale });
    if (list.kind !== "ready") {
      return list;
    }
    const key = pageKeyKey({ pathname, locale });
    const matches = list.items.filter((item) => item.facts.route.state === "served" && pageKeyKey(item.facts.route.key) === key);
    if (matches.length > 1) {
      return { kind: "conflict" };
    }
    const summary = matches[0];
    if (!summary) {
      const aliases = basis.extraPages.filter((page) => page.route.state === "redirect" && pageKeyKey(page.route.key) === key);
      if (aliases.length > 1) {
        return { kind: "conflict" };
      }
      if (aliases[0]) {
        return { kind: "found", value: { facts: aliases[0], group: [], body: null, headings: [], discovery: { markdown: "disabled", search: "disabled", llms: "exclude" } } };
      }
      return { kind: "not-found" };
    }
    try {
      const value = summary.facts.candidate.source.kind === "cms"
        ? await cms.read({ summary, collection })
        : await readFileContent({ summary, collection, files });
      if (!value) {
        return { kind: "not-found" };
      }
      value.group = basis.items.filter((item) => item.facts.translationGroupId === summary.facts.translationGroupId).map((item) => item.facts);
      return { kind: "found", value };
    } catch {
      return { kind: "failure", source: { sourceId: summary.facts.candidate.source.sourceId, state: "failed", failureCode: "unavailable" } };
    }
  }

  return { listCollection: listContentCollection, readByPath: readContentByPath, readCollectionBasis: readContentCollectionBasis, collectPageFacts: (input) => collectContentPageFacts({ ...input, dependencies }) };
}

export function selectCollectionResult({ config: contentConfig, basis, collection, locale, audience = "public" }: {
  config: ContentConfig; basis: ContentInventory; collection: ContentCollection; locale: Locale; audience?: "public" | "admin";
}): ContentCollectionResult {
  if (!contentConfig.collections[collection].enabled || !isEnabledLocale(locale)) {
    return { kind: "disabled" };
  }
  const failure = basis.sources.find((source) => source.state === "failed" || source.state === "configuration-error");
  if (failure?.state === "failed" || failure?.state === "configuration-error") {
    return { kind: "failure", source: { ...failure, state: failure.state } };
  }
  const enabledLocales = new Set(ENABLED_LOCALES);
  const items = basis.items.filter((item) => item.facts.collection === collection && item.facts.candidate.contentLocale === locale
    && (audience === "admin" || isPublicRouteOwner({ page: item.facts, sourceEnabled: true, enabledLocales })));
  const owners = new Set<string>();
  for (const item of items) {
    if (item.facts.route.state !== "served") {
      continue;
    }
    const key = pageKeyKey(item.facts.route.key);
    if (owners.has(key)) {
      return { kind: "failure", source: { sourceId: item.facts.candidate.source.sourceId, state: "configuration-error", failureCode: "configuration-conflict" } };
    }
    owners.add(key);
  }
  return { kind: "ready", items, sources: basis.sources };
}

