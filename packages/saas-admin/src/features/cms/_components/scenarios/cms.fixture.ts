/** @aiPurpose Keep finite CMS records derived from configured collections and enabled locales. */
import { cmsNavigationKeys, collectionSlugs } from "@xsaas/app/config/cms-collections.ts";
import { DEFAULT_LOCALE } from "@xsaas/app/config/i18n/config.ts";
import type { CmsEntryVersion, CmsMedia, CmsTag, GetCmsCollectionResult } from "@xsaas/saas-server/modules/cms/model/index.ts";
import type { CmsNavigationTreeResult } from "@xsaas/saas-server/modules/cms/navigation/index.ts";

export const scenarioCollection = collectionSlugs[0];
export const scenarioNavigationKey = cmsNavigationKeys[0];
const scenarioDate = new Date("2026-01-15T12:00:00.000Z");
export const scenarioContent = { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "A guide to a reliable editorial workflow." }] }] };
export const scenarioEntry = {
  id: "entry-scenario", collection: scenarioCollection, title: "Editorial workflow", slug: "editorial-workflow",
  content: scenarioContent, fields: {}, seoDescription: "A practical editorial guide.", status: "draft", publishedAt: null,
  featuredImageId: null, createdBy: "scenario-editor", locale: DEFAULT_LOCALE, sourceContentHashes: null,
  createdAt: scenarioDate, updatedAt: scenarioDate, updateCounter: 1,
} satisfies GetCmsCollectionResult;
export const scenarioTag = {
  id: "tag-scenario", name: "Editorial", slug: "editorial", description: "Authoring workflow", color: "#000000",
  locale: DEFAULT_LOCALE, createdBy: "scenario-editor", createdAt: scenarioDate, updatedAt: scenarioDate, updateCounter: 1,
} satisfies CmsTag;
export const scenarioMedia = {
  id: "media-scenario", fileName: "editorial-notes.txt", bucketKey: "scenario/editorial-notes.txt", mimeType: "text/plain",
  sizeInBytes: 128, width: null, height: null, alt: "Editorial notes", uploadedBy: "scenario-editor",
  createdAt: scenarioDate, updatedAt: scenarioDate, updateCounter: 1,
} satisfies CmsMedia;
export const scenarioVersion = {
  id: "version-scenario", entryId: scenarioEntry.id, versionNumber: 1, title: "Earlier editorial guide", slug: scenarioEntry.slug,
  content: scenarioContent, fields: {}, seoDescription: "Previous description", status: "draft", publishedAt: null,
  featuredImageId: null, createdBy: "scenario-editor", createdAt: scenarioDate, updatedAt: scenarioDate, updateCounter: 1,
} satisfies CmsEntryVersion;
export const scenarioTree = {
  nodes: [{ id: "group-scenario", navigationKey: scenarioNavigationKey, parentId: null, nodeType: "group", title: "Editorial guides",
    titleTranslations: null, icon: null, iconColor: null, entryId: null, slugSegment: "guides", resolvedPath: "/guides",
    sortOrder: 0, createdAt: scenarioDate, updatedAt: scenarioDate, updateCounter: 1, entry: null, children: [] }],
  iconBodyByKey: {},
} satisfies CmsNavigationTreeResult;
