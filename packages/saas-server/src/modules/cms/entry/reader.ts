import type { CmsEntryReadRepo } from "@xsaas/saas-server/modules/cms/repository/index.ts";
import "server-only";
import type { CmsEntryReader } from "./contracts";

import { getCmsCollectionCountParamsSchema, getCmsCollectionParamsSchema, getCmsEntryByIdParamsSchema, getCmsEntryBySlugParamsSchema, getEntryLocalesForSlugsParamsSchema, getEntryLocalesParamsSchema } from "./schemas";
import { DEFAULT_LOCALE, isKnownLocale, type Locale } from "@xsaas/app/config/i18n/config.ts";
import { isCmsEntryStatus } from "@xsaas/saas-server/modules/cms/model/index.ts";
import { computeEntryTranslatableHashes, computeStaleFields } from "../translation/translation-staleness";

export function createCmsEntryReader({ primary, cached, findById }: {
  primary: CmsEntryReadRepo;
  cached: Pick<CmsEntryReadRepo, "readCollection" | "countCollection" | "findBySlug" | "listPublishedLocales">;
  findById: CmsEntryReadRepo["findById"];
}): CmsEntryReader {
  return {
    getCmsCollection: (input) => cached.readCollection(getCmsCollectionParamsSchema.parse(input)),
    getFreshCmsCollection: (input) => primary.readCollection(getCmsCollectionParamsSchema.parse(input)),
    getCmsCollectionCount: (input) => cached.countCollection(getCmsCollectionCountParamsSchema.parse(input)),
    getFreshCmsCollectionCount: (input) => primary.countCollection(getCmsCollectionCountParamsSchema.parse(input)),
    getCmsEntryById: (input) => findById(getCmsEntryByIdParamsSchema.parse(input)),
    getCmsEntryBySlug: (input) => cached.findBySlug(getCmsEntryBySlugParamsSchema.parse(input)),
    getEntryLocales: (input) => cached.listPublishedLocales(getEntryLocalesParamsSchema.parse(input)),
    async getEntryLocaleSiblings(input) {
      const rows = await primary.listLocaleSnapshots(getEntryLocalesParamsSchema.parse(input));
      // The default-locale row is the canonical source; a translation is stale when its captured source-hash
      // snapshot no longer matches this row's live hashes. Hash it once for the whole group. No default row (a
      // translation without its base) → no staleness is reported.
      const sourceRow = rows.find((row) => row.locale === DEFAULT_LOCALE);
      const sourceHashes = sourceRow
        ? computeEntryTranslatableHashes({
            title: sourceRow.title,
            seoDescription: sourceRow.seoDescription,
            content: sourceRow.content,
          })
        : null;

      // Drop rows whose locale/status aren't in the known sets: a de-served or legacy
      // value must not be offered by the switcher as a valid sibling to link to.
      return rows.flatMap((row) => {
        if (!isKnownLocale(row.locale) || !isCmsEntryStatus(row.status)) {
          return [];
        }
        const staleFields =
          sourceHashes && row.locale !== DEFAULT_LOCALE
            ? computeStaleFields({
                snapshot: row.sourceContentHashes,
                current: sourceHashes,
              })
            : [];
        return [
          {
            id: row.id,
            locale: row.locale,
            status: row.status,
            isStale: staleFields.length > 0,
            staleFields,
          },
        ];
      });
    },
    async getEntryLocalesForSlugs(input) {
      const validated = getEntryLocalesForSlugsParamsSchema.parse(input);
      const coverage = new Map<string, Set<Locale>>();
      if (validated.slugs.length === 0) {
        return coverage;
      }
      const rows = await primary.listLocaleCoverage(validated);
      for (const row of rows) {
        if (!isKnownLocale(row.locale)) {
          continue;
        }
        const locales = coverage.get(row.slug) ?? new Set<Locale>();
        locales.add(row.locale);
        coverage.set(row.slug, locales);
      }
      return coverage;
    },
  };
}
