import type { CmsTaggedEntry } from "@xsaas/saas-server/modules/cms/model/index.ts";
import type { CmsTagReadRepo } from "@xsaas/saas-server/modules/cms/repository/index.ts";
import "server-only";
import { DEFAULT_LOCALE, type Locale } from "@xsaas/app/config/i18n/config.ts";
import { getCmsEntriesByTagIdParamsSchema, getCmsTagByIdParamsSchema, getCmsTagLocaleSiblingsParamsSchema } from "./schemas";
import type { CmsTagReader } from "./contracts";

export function createCmsTagReader({ store, readCachedTags, findById, readTaggedEntries }: {
  store: CmsTagReadRepo;
  readCachedTags: CmsTagReader["getCmsTags"];
  findById: CmsTagReadRepo["findById"];
  readTaggedEntries: CmsTagReadRepo["listTaggedEntries"];
}): CmsTagReader {
  return {
    getCmsTags: readCachedTags,
    async getFreshCmsTags(input) {
      const locale = input?.locale ?? DEFAULT_LOCALE;
      const tags = await store.listCanonicalTags({ locale, countPublishedPosts: input?.countPublishedPosts ?? false });
      if (locale === DEFAULT_LOCALE) {
        return tags;
      }
      // Counts and junctions belong to canonical anchors; translations replace display fields only.
      const labels = new Map((await store.listLabels({ locale })).map((label) => [label.slug, label]));
      return tags.map((tag) => {
        const label = labels.get(tag.slug);
        return label ? { ...tag, name: label.name, description: label.description } : tag;
      });
    },
    getCmsTagById: (id) => findById(getCmsTagByIdParamsSchema.parse(id)),
    getCmsTagLocaleSiblings: (slug) => store.listLocaleSiblings(getCmsTagLocaleSiblingsParamsSchema.parse(slug)),
    async getCmsTagLocaleCoverage() {
      const coverage = new Map<string, Set<Locale>>();
      for (const row of await store.listLocaleCoverage()) {
        const locales = coverage.get(row.slug) ?? new Set<Locale>();
        locales.add(row.locale);
        coverage.set(row.slug, locales);
      }
      return coverage;
    },
    async getCmsEntriesByTagId(input) {
      const entries = await readTaggedEntries(getCmsEntriesByTagIdParamsSchema.parse(input));
      return entries.reduce((groups, entry) => {
        (groups[entry.collection] ??= []).push(entry);
        return groups;
      }, {} as Record<string, CmsTaggedEntry[]>);
    },
  };
}
