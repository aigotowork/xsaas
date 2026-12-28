import type { CmsEntryRef, CmsTag } from "@xsaas/saas-server/modules/cms/model/index.ts";
import "server-only";

import {
  createCmsTagParamsSchema,
  createCmsTagTranslationParamsSchema,
  deleteCmsTagParamsSchema,
  updateCmsTagParamsSchema,
} from "@xsaas/saas-server/modules/cms/tags/schemas.ts";
import type {
  CreateCmsTagParams,
  CreateCmsTagTranslationParams,
  DeleteCmsTagParams,
  UpdateCmsTagParams,
} from "@xsaas/saas-server/modules/cms/tags/types.ts";

import { getBlogListPagePaths, getBlogTagPagePath } from "@xsaas/saas-server/modules/content/blog-routing.ts";
import { DEFAULT_LOCALE, type Locale } from "@xsaas/app/config/i18n/config.ts";

import type { CmsTagDependencies } from "../contracts";
import type { CmsTagWriter } from "./contracts";
export function createCmsTagWriter({ store, assertCmsEnabled, cache: { getCmsTagGroupEntryRefs, invalidateCmsTagGroupCaches }, translation: { translateTagFields } }: CmsTagDependencies): CmsTagWriter {
  // Invalidate only what a tag write can affect. For deletes, the caller must pass
  // `entryRefs` collected *before* the row (and its cascading junctions) is gone;
  // create/update can resolve them from the live group slug here.
  async function invalidateCmsTagMutationCaches({
    tagSlug,
    entryRefs,
    removedTagSlug,
  }: {
    tagSlug?: string;
    entryRefs?: CmsEntryRef[];
    // A slug the write renamed or deleted. The purge reads tag pages from D1, which no longer has it.
    removedTagSlug?: string;
  }) {
    const refs = entryRefs ?? (tagSlug ? await getCmsTagGroupEntryRefs({ tagSlug }) : []);
    const knownPagePathnames = removedTagSlug
      ? getBlogListPagePaths({ pathname: getBlogTagPagePath(removedTagSlug), postCount: refs.length })
      : [];

    await invalidateCmsTagGroupCaches({ entryRefs: refs, knownPagePathnames });
  }

  async function assertCanonicalTagSlugAvailable(slug: string) {
    const existingTag = await store.findTag({ slug, locale: DEFAULT_LOCALE });

    if (existingTag) {
      throw new Error(`Tag with slug "${slug}" already exists`);
    }
  }

  async function getCmsTagOrThrow(id: string) {
    const existingTag = await store.findTag({ id });

    if (!existingTag) {
      throw new Error(`Tag with id "${id}" not found`);
    }

    return existingTag;
  }

  async function assertTagNameAvailable({
    id,
    name,
    locale,
  }: {
    id: string;
    name: string | undefined;
    locale: Locale;
  }) {
    if (!name) {
      return;
    }

    const conflictingName = await store.findTag({ name, locale });

    if (conflictingName && conflictingName.id !== id) {
      throw new Error(`A tag named "${name}" already exists`);
    }
  }

  async function assertTagGroupSlugAvailable({
    slug,
    existingSlug,
  }: {
    slug: string;
    existingSlug: string;
  }) {
    const conflictingTag = slug === existingSlug ? undefined : await store.findTag({ slug });

    if (conflictingTag) {
      throw new Error(`Tag with slug "${slug}" already exists`);
    }
  }

  async function cascadeTagGroupFields({
    existingTag,
    slug,
    color,
  }: {
    existingTag: CmsTag;
    slug: string | undefined;
    color: string | undefined;
  }) {
    await cascadeTagGroupSlug({
      existingSlug: existingTag.slug,
      slug,
    });
    await cascadeTagGroupColor({
      groupSlug: slug ?? existingTag.slug,
      existingColor: existingTag.color,
      color,
    });
  }

  // `slug` and `color` are group-level: cascade them to every sibling so the
  // translation group stays linked and visually consistent.
  async function cascadeTagGroupSlug({
    existingSlug,
    slug,
  }: {
    existingSlug: string;
    slug: string | undefined;
  }) {
    if (slug === undefined || slug === existingSlug) {
      return;
    }

    await store.renameGroup({ fromSlug: existingSlug, toSlug: slug });
  }

  async function cascadeTagGroupColor({
    groupSlug,
    existingColor,
    color,
  }: {
    groupSlug: string;
    existingColor: string | null;
    color: string | undefined;
  }) {
    if (color !== undefined && color !== existingColor) {
        await store.recolorGroup({ slug: groupSlug, color });
    }
  }

  async function getSourceTagOrThrow({
    slug,
    sourceLocale,
  }: {
    slug: string;
    sourceLocale: Locale;
  }) {
    const sourceTag = await store.findTag({ slug, locale: sourceLocale });

    if (!sourceTag) {
      throw new Error(`Tag with slug "${slug}" and locale "${sourceLocale}" not found`);
    }

    return sourceTag;
  }

  async function assertTagTranslationMissing({
    slug,
    targetLocale,
  }: {
    slug: string;
    targetLocale: Locale;
  }) {
    const existingTranslation = await store.findTag({ slug, locale: targetLocale });

    if (existingTranslation) {
      throw new Error(`Tag "${slug}" already has a "${targetLocale}" translation`);
    }
  }

  async function translateCmsTagForLocale({
    sourceTag,
    sourceLocale,
    targetLocale,
    autoTranslate,
  }: {
    sourceTag: CmsTag;
    sourceLocale: Locale;
    targetLocale: Locale;
    autoTranslate: boolean;
  }) {
    if (!autoTranslate) {
      return {
        name: sourceTag.name,
        description: sourceTag.description,
        translated: false,
      };
    }

    return await translateTagFields({
      name: sourceTag.name,
      description: sourceTag.description,
      sourceLocale,
      targetLocale,
    });
  }

  async function assertTranslatedTagNameAvailable({
    name,
    targetLocale,
  }: {
    name: string;
    targetLocale: Locale;
  }) {
    const conflictingName = await store.findTag({ name, locale: targetLocale });

    if (conflictingName) {
      throw new Error(`A tag named "${name}" already exists in "${targetLocale}"`);
    }
  }

  async function createCmsTag(params: CreateCmsTagParams) {
    assertCmsEnabled();
    const validated = createCmsTagParamsSchema.parse(params);
    const { name, slug, description, color, createdBy } = validated;

    await assertCanonicalTagSlugAvailable(slug);

    const newTag = await store.insertTag({
      name,
      slug,
      description,
      color,
      locale: DEFAULT_LOCALE,
      createdBy,
    });

    // Brand-new canonical tag: no entries reference it yet, so this only busts the
    // tags catalog + sitemap.
    await invalidateCmsTagMutationCaches({ tagSlug: slug });

    return newTag;
  }

  async function updateCmsTag(params: UpdateCmsTagParams) {
    assertCmsEnabled();
    const validated = updateCmsTagParamsSchema.parse(params);
    const { id, name, slug, description, color } = validated;

    const existingTag = await getCmsTagOrThrow(id);

    // `name` is per-locale; guard uniqueness within this row's locale.
    await assertTagNameAvailable({
      id,
      name: name === existingTag.name ? undefined : name,
      locale: existingTag.locale,
    });

    const isSlugChanging = slug !== undefined && slug !== existingTag.slug;

    if (isSlugChanging) {
      // Siblings sharing existingTag.slug form the translation group and cascade to
      // the same new slug below, so only a different group using it is a conflict.
      await assertTagGroupSlugAvailable({ slug, existingSlug: existingTag.slug });
    }

    const updatedTag = await store.updateTag({ id, fields: { name, slug, description, color } });

    await cascadeTagGroupFields({ existingTag, slug, color });

    // After the cascade the whole group shares the new slug, so resolve affected
    // entries by it (falls back to the unchanged slug when only name/description moved).
    await invalidateCmsTagMutationCaches({
      tagSlug: slug ?? existingTag.slug,
      removedTagSlug: isSlugChanging ? existingTag.slug : undefined,
    });

    return updatedTag;
  }

  async function deleteCmsTag(id: DeleteCmsTagParams) {
    assertCmsEnabled();
    const validated = deleteCmsTagParamsSchema.parse(id);

    const existingTag = await store.findTag({ id: validated });

    if (!existingTag) {
      return undefined;
    }

    // Collect the entries that reference this tag before the delete cascades the
    // junction rows away — afterward they'd be unrecoverable for invalidation.
    const entryRefs = await getCmsTagGroupEntryRefs({ tagSlug: existingTag.slug });

    if (existingTag.locale === DEFAULT_LOCALE) {
      // Deleting the canonical tag removes the whole translation group; junction
      // rows reference the canonical id and cascade-delete the tag from entries.
      await store.deleteTag({ slug: existingTag.slug });
    } else {
      // Deleting a translation drops just that locale; junctions are untouched.
      await store.deleteTag({ id: validated });
    }

    await invalidateCmsTagMutationCaches({ entryRefs, removedTagSlug: existingTag.slug });

    return existingTag;
  }

  // Creates a translation of a canonical tag: a sibling row sharing `slug`/`color`
  // with a different locale and an AI-translated (or verbatim) name/description.
  async function createCmsTagTranslation(
    params: CreateCmsTagTranslationParams
  ) {
    assertCmsEnabled();
    const validated = createCmsTagTranslationParamsSchema.parse(params);
    const { slug, sourceLocale, targetLocale, createdBy, autoTranslate } = validated;

    const sourceTag = await getSourceTagOrThrow({ slug, sourceLocale });
    await assertTagTranslationMissing({ slug, targetLocale });
    const translated = await translateCmsTagForLocale({
      sourceTag,
      sourceLocale,
      targetLocale,
      autoTranslate,
    });

    // `name` is unique per locale; surface a clear error rather than hitting the
    // DB constraint for a different tag already owning the translated name.
    await assertTranslatedTagNameAvailable({ name: translated.name, targetLocale });

    const newTag = await store.insertTag({
      name: translated.name,
      slug: sourceTag.slug,
      description: translated.description,
      color: sourceTag.color,
      locale: targetLocale,
      createdBy,
    });

    await invalidateCmsTagMutationCaches({ tagSlug: sourceTag.slug });

    return { ...newTag, aiTranslated: translated.translated };
  }

  return { createCmsTag, updateCmsTag, deleteCmsTag, createCmsTagTranslation };
}
