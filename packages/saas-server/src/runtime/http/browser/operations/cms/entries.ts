/** @aiPurpose Bind entries browser operations while preserving native domain and browser effects. */
import "server-only";
import type { CmsService } from "@xsaas/saas-server/modules/cms/index.ts";
import { implement } from "@orpc/server";
import { cmsContract } from "@xsaas/saas-server/contracts/browser/cms.ts";
import { operationMiddleware, type OperationContext } from "@xsaas/saas-server/runtime/operation/operation.ts";
import type { CmsEntry } from "@xsaas/saas-server/modules/cms/model/index.ts";
import { ActionError } from "@xsaas/saas-server/contracts/action-error.ts";
import { assertCmsEnabled } from "@xsaas/saas-server/modules/cms/index.ts";
import { CMS_STATUS_FILTER_ALL } from "@xsaas/saas-server/modules/cms/model/index.ts";

import { withCmsCachePurgeReport } from "@xsaas/saas-server/modules/cms/cache/cms-cache-purge-report.ts";
import { DEFAULT_LOCALE, ENABLED_LOCALES, isKnownLocale } from "@xsaas/app/config/i18n/config.ts";
import type { CmsEntryListRow } from "@xsaas/saas-server/contracts/browser/cms-types.ts";

const implementation = implement({ listCmsEntries: cmsContract.listCmsEntries, createCmsEntry: cmsContract.createCmsEntry, updateCmsEntry: cmsContract.updateCmsEntry, deleteCmsEntry: cmsContract.deleteCmsEntry, createTranslation: cmsContract.createTranslation, retranslateTranslation: cmsContract.retranslateTranslation, markTranslationReviewed: cmsContract.markTranslationReviewed, generateSeoDescription: cmsContract.generateSeoDescription }).$context<{ operation: OperationContext; cms: CmsService; actorId: string; }>().use(operationMiddleware);

async function requireUpdatedEntry(updated: CmsEntry | null): Promise<CmsEntry> {
  if (!updated) {
    throw new ActionError("NOT_FOUND", { key: "Client.Admin.Cms.entryNotFound" });
  }

  return updated;
}

/** @aiPurpose Share the entries implementation with generated browser Actions. @aiUsage Supply the common trusted operation context. */
export const cmsEntriesRouter = implementation.router({
  listCmsEntries: implementation.listCmsEntries.handler(async ({ input, context }) => {
    assertCmsEnabled();

    // The admin table must list every locale's rows: a new non-default-locale DRAFT
    // translation otherwise has no row to edit/publish, since getCmsCollection /
    // getCmsCollectionCount default to locale-filtered (DEFAULT_LOCALE) for public callers.
    const [entries, totalCount] = await Promise.all([
      context.cms.entries.getFreshCmsCollection({
        collectionSlug: input.collection,
        status: input.status,
        limit: input.limit,
        offset: input.offset,
        allLocales: true,
        includeRelations: {
          createdByUser: true,
          tags: true,
        },
      }),
      context.cms.entries.getFreshCmsCollectionCount({
        collectionSlug: input.collection,
        status: input.status,
        allLocales: true,
      }),
    ]);

    // Annotate each row with the enabled locales missing from its (collection, slug) translation group, so the
    // table can flag incomplete translations. When i18n is disabled, ENABLED_LOCALES is just the default
    // locale, so this is a no-op (nothing is ever "missing").
    const coverage = await context.cms.entries.getEntryLocalesForSlugs({
      collectionSlug: input.collection,
      slugs: entries.map((entry) => entry.slug),
      status: CMS_STATUS_FILTER_ALL,
    });

    const entriesWithCoverage: CmsEntryListRow[] = entries.map((entry) => {
      const present = coverage.get(entry.slug) ?? new Set();
      return {
        ...entry,
        missingLocales: ENABLED_LOCALES.filter((locale) => !present.has(locale)),
        // Total locale rows in the group (all present locales, not just enabled
        // ones) — the delete cascade drops every one of them.
        translationGroupSize: present.size || 1,
      };
    });

    return { entries: entriesWithCoverage, totalCount };
  }),
  createCmsEntry: implementation.createCmsEntry.handler(({ input, context }) => withCmsCachePurgeReport(async () => {
    assertCmsEnabled();

    const newEntry = await context.cms.entries.createCmsEntry({
      ...input,
      collectionSlug: input.collection,
      createdBy: context.actorId,
    });

    return newEntry;
  })),
  updateCmsEntry: implementation.updateCmsEntry.handler(({ input, context }) => withCmsCachePurgeReport(async () => {
    assertCmsEnabled();

    const updatedEntry = await context.cms.entries.updateCmsEntry(input);

    if (!updatedEntry) {
      throw new ActionError("NOT_FOUND", { key: "Client.Admin.Cms.entryNotFound" });
    }

    return updatedEntry;
  })),
  deleteCmsEntry: implementation.deleteCmsEntry.handler(({ input, context }) => withCmsCachePurgeReport(async () => {
    assertCmsEnabled();

    await context.cms.entries.deleteCmsEntry({ id: input.id });

    return { success: true };
  })),
  createTranslation: implementation.createTranslation.handler(({ input, context }) => withCmsCachePurgeReport(async () => {
    assertCmsEnabled();

    const newEntry = await context.cms.entries.createCmsEntryTranslation({
      collectionSlug: input.collection,
      slug: input.slug,
      sourceLocale: input.sourceLocale,
      targetLocale: input.targetLocale,
      createdBy: context.actorId,
      autoTranslate: input.autoTranslate,
    });

    return newEntry;
  })),
  retranslateTranslation: implementation.retranslateTranslation.handler(({ input, context }) => withCmsCachePurgeReport(async () => {
    assertCmsEnabled();

    return requireUpdatedEntry(await context.cms.entries.retranslateCmsEntry({ id: input.id }));
  })),
  markTranslationReviewed: implementation.markTranslationReviewed.handler(async ({ input, context }) => {
    assertCmsEnabled();

    return requireUpdatedEntry(await context.cms.entries.markCmsEntryTranslationReviewed({ id: input.id }));
  }),
  generateSeoDescription: implementation.generateSeoDescription.handler(async ({ input, context }) => {
    assertCmsEnabled();

    const entry = await context.cms.entries.getCmsEntryById({ id: input.id });

    if (!entry) {
      throw new ActionError("NOT_FOUND", { key: "Client.Admin.Cms.entryNotFound" });
    }

    const description = await context.cms.translation.generateSeoDescription({
      title: entry.title,
      content: entry.content,
      collectionSlug: entry.collection,
      locale: isKnownLocale(entry.locale) ? entry.locale : DEFAULT_LOCALE,
    });

    if (!description) {
      throw new ActionError("INTERNAL_SERVER_ERROR", { key: "Client.Admin.Cms.seoGenerateError" });
    }

    return { description };
  }),
});
