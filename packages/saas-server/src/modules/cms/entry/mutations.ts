import type { CmsEntry, SourceContentHashes } from "@xsaas/saas-server/modules/cms/model/index.ts";
import "server-only";

import type { JSONContent } from "@tiptap/core";

import { cmsConfig, type CollectionsUnion } from "@xsaas/app/config/cms-collections.ts";
import { CMS_ENTRY_STATUS } from "@xsaas/saas-server/modules/cms/model/index.ts";

import { ActionError } from "@xsaas/saas-server/contracts/action-error.ts";

import { reportCmsContentCommitted, runCmsPostCommitEffect } from "@xsaas/saas-server/modules/cms/cache/cms-cache-purge-report.ts";

import { getPublishStateChange } from "@xsaas/saas-server/modules/cms/cache/cms-invalidation-scopes.ts";

import {
  handlePublishedAt,
  validateEntryFields,
  validateSeoDescription,
} from "@xsaas/saas-server/modules/cms/entry/helpers.ts";

import {
  createCmsEntryParamsSchema,
  createCmsEntryTranslationParamsSchema,
  deleteCmsEntryParamsSchema,
  updateCmsEntryParamsSchema,
} from "@xsaas/saas-server/modules/cms/entry/schemas.ts";
import type {
  CreateCmsEntryParams,
  CreateCmsEntryTranslationParams,
  DeleteCmsEntryParams,
  UpdateCmsEntryParams,
} from "@xsaas/saas-server/modules/cms/entry/types.ts";

import {
  computeEntryTranslatableHashes,
  computeStaleFields,
} from "@xsaas/saas-server/modules/cms/translation/translation-staleness.ts";
import { DEFAULT_LOCALE, isKnownLocale } from "@xsaas/app/config/i18n/config.ts";

import { z } from "@xsaas/saas-server/contracts/validation.ts";
import { idField } from "@xsaas/saas-server/contracts/schemas/fields.ts";

import type { CmsEntryWriter } from "./contracts";
import type { CmsEntryMutationDependencies } from "../contracts";

export function createCmsEntryWriter({ store, assertCmsEnabled, cache: { invalidateDeletedCmsEntry, invalidateEntryAndCollection }, paths: { getCmsNavigationEntryPaths }, search, publishing: { deleteCmsPublishSchedule, syncCmsPublishSchedule }, groups: { assertCmsSlugAvailable, syncCmsGroupSearch }, history: { recordCmsEntryVersion }, media: { syncEntryMediaRelationships }, translation: { translateEntryFields, generateSeoDescription }, now }: CmsEntryMutationDependencies): CmsEntryWriter {

  // Admin tooling is English-only, so this is plain copy, not a catalog key.
  const RETRANSLATE_UNAVAILABLE_MESSAGE =
    "AI translation was unavailable, so the translation was not changed. Try again later, or " +
    "edit it by hand.";

  async function createCmsEntry<T extends CollectionsUnion>(
    params: CreateCmsEntryParams<T>
  ): Promise<CmsEntry> {
    assertCmsEnabled();
    const validated = createCmsEntryParamsSchema.parse(params);
    const { collectionSlug, slug, title, content, fields, seoDescription, status, publishedAt, createdBy, tagIds, featuredImageId } = validated;

    const collection = cmsConfig.collections[collectionSlug as T];
    if (!collection) {
      throw new Error(`Collection "${String(collectionSlug)}" not found in CMS config`);
    }

    const validatedFields = validateEntryFields({ fields, collection });

    let finalSeoDescription = seoDescription;
    if (!finalSeoDescription || finalSeoDescription.trim() === "") {
      const generatedDescription = await generateSeoDescription({
        title,
        content,
        collectionSlug: collection.slug as CollectionsUnion,
      });
      if (generatedDescription) {
        finalSeoDescription = generatedDescription;
      }
    }

    validateSeoDescription(finalSeoDescription);

    const existingEntry = await store.findEntry({
        collection: collection.slug as CollectionsUnion,
        slug,
        locale: DEFAULT_LOCALE,
      });

    if (existingEntry) {
      throw new Error(`Entry with slug "${slug}" already exists in collection "${collection.slug}" for locale "${DEFAULT_LOCALE}"`);
    }

    const finalPublishedAt = handlePublishedAt({ status, publishedAt, now: now() });

    const newEntry = await store.insertEntry({
      collection: collection.slug as CollectionsUnion,
      slug,
      locale: DEFAULT_LOCALE,
      title,
      content,
      fields: validatedFields,
      seoDescription: finalSeoDescription,
      status,
      publishedAt: finalPublishedAt,
      createdBy,
      featuredImageId,
    });

    reportCmsContentCommitted();

    if (tagIds && tagIds.length > 0) {
      await runCmsPostCommitEffect({ effect: "tags", run: () => store.addEntryTags({ entryId: newEntry.id, tagIds }) });
    }

    await syncCreatedEntrySideEffects({ entry: newEntry });

    await runCmsPostCommitEffect({ effect: "schedule", run: () => syncCmsPublishSchedule(newEntry) });

    return newEntry;
  }

  async function syncCreatedEntrySideEffects({
    entry,
  }: {
    entry: CmsEntry;
  }): Promise<void> {
    const collectionSlug = entry.collection;

    await runCmsPostCommitEffect({ effect: "media", run: () => syncEntryMediaRelationships({
      entryId: entry.id,
      content: entry.content,
      featuredImageId: entry.featuredImageId,
    }) });

    await runCmsPostCommitEffect({ effect: "search", run: () => search.syncCmsEntrySearch({
      entryId: entry.id,
      collection: collectionSlug,
      slug: entry.slug,
      title: entry.title,
      seoDescription: entry.seoDescription,
      content: entry.content,
    }) });

    // Only a published row is warmed back: a draft would fetch a 404 and store nothing.
    await runCmsPostCommitEffect({ effect: "cache", run: () => invalidateEntryAndCollection({
      collectionSlug,
      slug: entry.slug,
      warm: entry.status === CMS_ENTRY_STATUS.PUBLISHED,
      publishStateChange: getPublishStateChange({ statusBefore: null, statusAfter: entry.status }),
    }) });
  }

  async function resolveUpdatedSeoDescription({
    content,
    existingEntry,
    seoDescription,
    title,
  }: {
    content: UpdateCmsEntryParams["content"];
    existingEntry: CmsEntry;
    seoDescription: UpdateCmsEntryParams["seoDescription"];
    title: UpdateCmsEntryParams["title"];
  }): Promise<string | null | undefined> {
    const contentOrTitleChanged = content !== undefined || title !== undefined;
    const shouldGenerateSeo =
      seoDescription === undefined &&
      contentOrTitleChanged &&
      (!existingEntry.seoDescription || existingEntry.seoDescription.trim() === "");

    if (!shouldGenerateSeo) {
      return seoDescription;
    }

    const generatedDescription = await generateSeoDescription({
      title: title ?? existingEntry.title,
      content: (content ?? existingEntry.content) as JSONContent,
      collectionSlug: existingEntry.collection,
      // `locale` is a raw text column; fall back to the default if it left the catalog.
      locale: isKnownLocale(existingEntry.locale) ? existingEntry.locale : DEFAULT_LOCALE,
    });

    return generatedDescription || seoDescription;
  }

  async function updateCmsEntry(params: UpdateCmsEntryParams): Promise<CmsEntry | null> {
    assertCmsEnabled();
    const validated = updateCmsEntryParamsSchema.parse(params);
    const { id, slug, title, content, fields, seoDescription, status, publishedAt, tagIds, featuredImageId, sourceContentHashes } = validated;

    const existingEntry = await store.findEntry({ id });

    if (!existingEntry) {
      throw new Error(`Entry with id "${id}" not found`);
    }

    const collection = cmsConfig.collections[existingEntry.collection];
    if (!collection) {
      throw new Error(`Collection "${existingEntry.collection}" not found in CMS config`);
    }

    let validatedFields: Record<string, unknown> | undefined = undefined;
    if (fields !== undefined) {
      validatedFields = validateEntryFields({ fields, collection });
    }

    const finalSeoDescription = await resolveUpdatedSeoDescription({
      content,
      existingEntry,
      seoDescription,
      title,
    });

    validateSeoDescription(finalSeoDescription);

    const isSlugChanging = slug !== undefined && slug !== existingEntry.slug;

    if (isSlugChanging) {
      await assertCmsSlugAvailable({ collection: existingEntry.collection, slug });
    }

    const finalStatus = status ?? existingEntry.status;
    const finalPublishedAt = handlePublishedAt({ status: finalStatus, publishedAt, existingEntry, now: now() });

    const updateData = {
      slug,
      title,
      content,
      fields: validatedFields,
      seoDescription: finalSeoDescription,
      status,
      publishedAt: finalPublishedAt,
      featuredImageId,
      sourceContentHashes,
    };

    const filteredUpdateData = Object.fromEntries(
      Object.entries(updateData).filter(([__, value]) => value !== undefined)
    );

    const updatedEntry = await store.updateEntry({
      id,
      patch: filteredUpdateData,
      ...(isSlugChanging ? { renameGroup: { collection: existingEntry.collection, fromSlug: existingEntry.slug, toSlug: slug } } : {}),
    });

    if (!updatedEntry) {
      return null;
    }
    reportCmsContentCommitted();

    if (tagIds) {
      await runCmsPostCommitEffect({ effect: "tags", run: () => store.replaceEntryTags({ entryId: id, tagIds }) });
    }

    if (content !== undefined || featuredImageId !== undefined) {
      await runCmsPostCommitEffect({ effect: "media", run: () => syncEntryMediaRelationships({
        entryId: id,
        content: content ?? existingEntry.content,
        featuredImageId: featuredImageId !== undefined ? featuredImageId : existingEntry.featuredImageId,
      }) });
    }

    let scheduleEntries = [updatedEntry];
    await runCmsPostCommitEffect({ effect: "search", run: async () => {
      // A slug change moved every locale row, and the index stores the slug, so all rows re-index.
      if (isSlugChanging) {
        scheduleEntries = await syncCmsGroupSearch({ collection: updatedEntry.collection, slug: updatedEntry.slug });
      } else {
        await search.syncCmsEntrySearch({
          entryId: updatedEntry.id,
          collection: updatedEntry.collection,
          slug: updatedEntry.slug,
          title: updatedEntry.title,
          seoDescription: updatedEntry.seoDescription,
          content: updatedEntry.content,
        });
      }
    } });

    await runCmsPostCommitEffect({ effect: "version", run: () => recordCmsEntryVersion({
      existingEntry,
      snapshot: {
        title: title ?? existingEntry.title,
        content: (content ?? existingEntry.content) as JSONContent,
        fields: validatedFields ?? existingEntry.fields,
        slug: slug ?? existingEntry.slug,
        seoDescription: finalSeoDescription ?? existingEntry.seoDescription,
        status: status ?? existingEntry.status,
        publishedAt: updatedEntry.publishedAt,
        featuredImageId: featuredImageId !== undefined ? featuredImageId : existingEntry.featuredImageId,
      },
    }) });

    const oldSlug = existingEntry.slug;
    const newSlug = slug ?? oldSlug;
    const collectionSlug = existingEntry.collection;

    // A rename leaves the old slug's page stored and its tag live, so both slugs go; only the new one
    // is warmed back, and only when the row is published.
    await runCmsPostCommitEffect({ effect: "cache", run: () => invalidateEntryAndCollection({
      collectionSlug,
      slug: newSlug,
      alsoPurgeSlugs: [oldSlug],
      warm: updatedEntry?.status === CMS_ENTRY_STATUS.PUBLISHED,
      publishStateChange: getPublishStateChange({
        statusBefore: existingEntry.status,
        statusAfter: updatedEntry.status,
      }),
    }) });

    for (const entry of scheduleEntries) {
      await runCmsPostCommitEffect({ effect: "schedule", run: () => syncCmsPublishSchedule(entry) });
    }

    return updatedEntry || null;
  }

  async function deleteCmsEntry(params: DeleteCmsEntryParams): Promise<CmsEntry> {
    assertCmsEnabled();
    const validated = deleteCmsEntryParamsSchema.parse(params);
    const { id } = validated;

    const existingEntry = await store.findEntry({ id });

    if (!existingEntry) {
      throw new Error(`Entry with id "${id}" not found`);
    }

    const collectionSlug = existingEntry.collection;
    const slug = existingEntry.slug;

    // Navigation anchors on the default-locale row (its `entryId` FK) and that same row is the i18n fallback
    // base, so deleting it must take the whole translation group: a surviving translation sibling would be
    // orphaned (no fallback) and its nav item cascades away regardless. Deleting a translation drops just that locale row. Mirrors deleteCmsTag's canonical-vs-translation policy.
    const entriesToDelete = existingEntry.locale === DEFAULT_LOCALE
      ? await store.listGroup({ collection: collectionSlug, slug })
      : [existingEntry];

    // The navigation item cascades away with the anchor row, so its page path is read first.
    const pagePathnames = await getCmsNavigationEntryPaths({ entries: [{ collection: collectionSlug, slug }] });

    // Foreign keys cascade media and navigation rows in the same statement as the entry group.
    await store.deleteEntries({ ids: entriesToDelete.map((entry) => entry.id) });
    reportCmsContentCommitted();
    for (const entry of entriesToDelete) {
      await runCmsPostCommitEffect({ effect: "search", run: () => search.removeCmsEntrySearch({ entryId: entry.id }) });
      await runCmsPostCommitEffect({ effect: "schedule", run: () => deleteCmsPublishSchedule(entry.id) });
    }

    // Every sibling shares (collection, slug), so one invalidation covers the group.
    await runCmsPostCommitEffect({ effect: "cache", run: () => invalidateDeletedCmsEntry({
      collectionSlug,
      slug,
      pagePathnames,
      publishStateChange: entriesToDelete
        .map((entry) => getPublishStateChange({ statusBefore: entry.status, statusAfter: null }))
        .find((change) => change !== null) ?? null,
    }) });

    return existingEntry;
  }

  // Creates a new translation: a sibling row sharing (collection, slug) with a
  // different locale, seeded as a DRAFT copy of the source content for a translator
  // to edit in place. Does not touch the source row.
  async function createCmsEntryTranslation<T extends CollectionsUnion>(
    params: CreateCmsEntryTranslationParams
  ): Promise<CmsEntry & { aiTranslated: boolean }> {
    assertCmsEnabled();
    const validated = createCmsEntryTranslationParamsSchema.parse(params);
    const { collectionSlug, slug, sourceLocale, targetLocale, createdBy, autoTranslate } = validated;

    const collection = cmsConfig.collections[collectionSlug as T];
    if (!collection) {
      throw new Error(`Collection "${String(collectionSlug)}" not found in CMS config`);
    }

    const sourceEntry = await store.findEntry({
        collection: collection.slug as CollectionsUnion,
        slug,
        locale: sourceLocale,
      });

    if (!sourceEntry) {
      throw new Error(
        `Entry with slug "${slug}" and locale "${sourceLocale}" not found in collection "${collection.slug}"`
      );
    }

    const existingTranslation = await store.findEntry({
        collection: collection.slug as CollectionsUnion,
        slug,
        locale: targetLocale,
      });

    if (existingTranslation) {
      throw new Error(
        `Entry with slug "${slug}" already has a "${targetLocale}" translation in collection "${collection.slug}"`
      );
    }

    // AI-translate the seeded copy from the source locale. The model never sees the
    // ProseMirror structure — only leaf strings are translated and written back —
    // and any failure falls back to a verbatim copy (see translateEntryFields).
    const translated = autoTranslate
      ? await translateEntryFields({
          title: sourceEntry.title,
          seoDescription: sourceEntry.seoDescription,
          content: sourceEntry.content,
          sourceLocale,
          targetLocale,
        })
      : {
          title: sourceEntry.title,
          seoDescription: sourceEntry.seoDescription,
          content: sourceEntry.content,
          translated: false,
        };

    // Snapshot the canonical (default-locale) source's content hashes so the editor can later detect when that
    // source drifts. Translating straight from the default locale means we already hold it; otherwise fetch it.
    // No default row, or the target IS the default locale → null (nothing canonical to be stale against).
    const defaultSourceEntry =
      sourceLocale === DEFAULT_LOCALE
        ? sourceEntry
        : await store.findEntry({
              collection: collection.slug as CollectionsUnion,
              slug,
              locale: DEFAULT_LOCALE,
            });

    const sourceContentHashes: SourceContentHashes | null =
      targetLocale !== DEFAULT_LOCALE && defaultSourceEntry
        ? computeEntryTranslatableHashes({
            title: defaultSourceEntry.title,
            seoDescription: defaultSourceEntry.seoDescription,
            content: defaultSourceEntry.content,
          })
        : null;

    const newEntry = await store.insertEntry({
      collection: collection.slug as CollectionsUnion,
      slug,
      locale: targetLocale,
      title: translated.title,
      content: translated.content,
      fields: sourceEntry.fields,
      seoDescription: translated.seoDescription,
      featuredImageId: sourceEntry.featuredImageId,
      status: CMS_ENTRY_STATUS.DRAFT,
      createdBy,
      sourceContentHashes,
    });

    reportCmsContentCommitted();

    await runCmsPostCommitEffect({ effect: "tags", run: async () => {
      const tagIds = await store.readEntryTags({ entryId: sourceEntry.id });
      await store.addEntryTags({ entryId: newEntry.id, tagIds });
    } });

    await syncCreatedEntrySideEffects({ entry: newEntry });

    return { ...newEntry, aiTranslated: translated.translated };
  }

  // Loads a non-default translation row together with its canonical (default-locale)
  // source and the source's current hashes. Throws if either row is missing or if `id` is the source.
  async function loadTranslationWithSource(id: string): Promise<{
    translationEntry: CmsEntry;
    sourceEntry: CmsEntry;
    currentHashes: SourceContentHashes;
  }> {

    const translationEntry = await store.findEntry({ id });
    if (!translationEntry) {
      throw new Error(`Entry with id "${id}" not found`);
    }
    if (translationEntry.locale === DEFAULT_LOCALE) {
      throw new Error("The default-locale entry is the source and is never out of date");
    }

    const sourceEntry = await store.findEntry({
        collection: translationEntry.collection,
        slug: translationEntry.slug,
        locale: DEFAULT_LOCALE,
      });
    if (!sourceEntry) {
      throw new Error(`No default-locale source found for "${translationEntry.slug}"`);
    }

    const currentHashes = computeEntryTranslatableHashes({
      title: sourceEntry.title,
      seoDescription: sourceEntry.seoDescription,
      content: sourceEntry.content,
    });

    return { translationEntry, sourceEntry, currentHashes };
  }

  // Moves only the source-hash snapshot on a translation row — no content change, so
  // (unlike updateCmsEntry) it creates no version-history row and needs no search/media
  // re-sync. The editor's sibling read is uncached, so a refresh clears the stale flag.
  async function snapshotSourceContentHashes({ id, sourceContentHashes }: {
    id: string;
    sourceContentHashes: SourceContentHashes;
  }): Promise<CmsEntry | null> {
    const updated = await store.updateEntry({ id, patch: { sourceContentHashes } });
    if (updated) {
      reportCmsContentCommitted();
    }
    return updated ?? null;
  }

  // Re-translates a stale translation from the canonical source, overwriting only the fields that drifted,
  // then re-snapshots the source hashes so the row reads as up to date. Translations are treated as
  // disposable AI output (not hand-tuned), so overwriting is safe; translating only the changed fields avoids re-processing an unchanged body on a title-only edit.
  async function retranslateCmsEntry(params: { id: string }): Promise<CmsEntry | null> {
    assertCmsEnabled();
    const { id } = (z.object({ id: idField() })).parse(params);

    const { translationEntry, sourceEntry, currentHashes } = await loadTranslationWithSource(id);

    const staleFields = computeStaleFields({
      snapshot: translationEntry.sourceContentHashes,
      current: currentHashes,
    });

    // Nothing drifted (or no baseline) — just re-anchor the snapshot so any badge clears.
    if (staleFields.length === 0) {
      return snapshotSourceContentHashes({ id, sourceContentHashes: currentHashes });
    }

    // `locale` is a raw text column, so narrow it at runtime rather than trusting an
    // `as` cast: a row whose locale left the catalog (removed from LOCALES, or hand-inserted)
    // must fail loudly instead of firing a mis-targeted translation request.
    const targetLocale = translationEntry.locale;
    if (!isKnownLocale(targetLocale)) {
      throw new Error(`Translation entry "${id}" has an unsupported locale: "${targetLocale}"`);
    }

    const translated = await translateEntryFields({
      title: sourceEntry.title,
      seoDescription: sourceEntry.seoDescription,
      content: sourceEntry.content,
      sourceLocale: DEFAULT_LOCALE,
      targetLocale,
      only: staleFields,
    });

    // A failed or partial AI run returns source text. Writing it with fresh hashes would mark
    // untranslated copy as up to date, so leave the row stale and refuse.
    if (!translated.translated) {
      throw new ActionError("SERVICE_UNAVAILABLE", RETRANSLATE_UNAVAILABLE_MESSAGE);
    }

    // Overwrite only the drifted fields; keep the existing translation for the rest.
    // Re-snapshot ALL hashes — the row is now aligned with the current source.
    return updateCmsEntry({
      id,
      title: staleFields.includes("title") ? translated.title : undefined,
      // updateCmsEntry treats undefined as "leave unchanged"; a null translated SEO
      // (source has none) maps to undefined rather than clearing, matching the form.
      seoDescription: staleFields.includes("seoDescription")
        ? translated.seoDescription ?? undefined
        : undefined,
      content: staleFields.includes("content") ? translated.content : undefined,
      sourceContentHashes: currentHashes,
    });
  }

  // Clears the stale flag without changing content: re-snapshots the current source
  // hashes onto the translation. Escape hatch for when an admin has reconciled the
  // translation by hand and just wants the badge to go away.
  async function markCmsEntryTranslationReviewed(
    params: { id: string }
  ): Promise<CmsEntry | null> {
    assertCmsEnabled();
    const { id } = (z.object({ id: idField() })).parse(params);

    const { translationEntry, currentHashes } = await loadTranslationWithSource(id);

    return snapshotSourceContentHashes({ id: translationEntry.id, sourceContentHashes: currentHashes });
  }

  return { createCmsEntry, updateCmsEntry, deleteCmsEntry, createCmsEntryTranslation, retranslateCmsEntry, markCmsEntryTranslationReviewed };
}
