/** @aiPurpose Own CMS entry, media, navigation, version and tag persistence declarations. */
import { sqliteTable, integer, text, index, uniqueIndex } from "drizzle-orm/sqlite-core";
import { commonColumns } from "@xsaas/saas-server/runtime/storage/common-columns.ts";
import { createRandomId } from "@xsaas/saas-server/runtime/utils/random-token.ts";
import { userTable } from "@xsaas/saas-server/modules/identity/storage/user-schema.ts";
import type { JSONContent } from "@tiptap/core";
import { DEFAULT_LOCALE, type Locale } from "@xsaas/app/config/i18n/config.ts";
import type { CmsNavigationKey, CollectionsUnion } from "@xsaas/app/config/cms-collections.ts";
import { CMS_ENTRY_STATUS, cmsEntryStatusTuple, cmsNavigationNodeTypeTuple, type CmsEntryStatus, type SourceContentHashes, type CmsIconBody, type CmsNavigationNodeType } from "../model/index";

export const cmsMediaTable = sqliteTable("cms_media", {
  ...commonColumns,
  id: text().primaryKey().$defaultFn(() => `cms_mda_${createRandomId()}`).notNull(),
  fileName: text().notNull(),
  mimeType: text().notNull(),
  sizeInBytes: integer().notNull(),
  bucketKey: text().notNull(),
  width: integer(),
  height: integer(),
  alt: text(),
  uploadedBy: text().notNull().references(() => userTable.id),
}, (table) => ([
  // Index for filtering by mime type (e.g., get all images, videos, etc.)
  index('cms_media_mime_type_idx').on(table.mimeType),
  // Index for sorting by creation date (most recent uploads)
  index('cms_media_created_at_idx').on(table.createdAt),
  // Index for finding all media uploaded by a user
  index('cms_media_uploaded_by_idx').on(table.uploadedBy),
  uniqueIndex('cms_media_bucketKey_unique').on(table.bucketKey),
]));

const cmsEntryCommonColumns = {
  title: text().notNull(),
  content: text({ mode: 'json' }).$type<JSONContent>().notNull(),
  fields: text({ mode: 'json' }).default('{}').$type<Record<string, unknown>>().notNull(),
  slug: text().notNull(),
  seoDescription: text(),
  status: text({
    enum: cmsEntryStatusTuple,
  }).notNull().$type<CmsEntryStatus>().notNull(),
  publishedAt: integer({ mode: 'timestamp' }),
  featuredImageId: text().references(() => cmsMediaTable.id, { onDelete: 'set null' }),
  createdBy: text().notNull().references(() => userTable.id),
};

export const cmsEntryTable = sqliteTable("cms_entry", {
  ...commonColumns,
  id: text().primaryKey().$defaultFn(() => `cms_ent_${createRandomId()}`).notNull(),
  collection: text().$type<CollectionsUnion>().notNull(),
  ...cmsEntryCommonColumns,
  status: text({
    enum: cmsEntryStatusTuple,
  }).default(CMS_ENTRY_STATUS.DRAFT).$type<CmsEntryStatus>().notNull(), // Override status to add default
  // Language of this entry. Translations of one logical entry share (collection, slug)
  // and differ by locale. The shared default keeps existing rows valid and inert.
  locale: text().$type<Locale>().notNull().default(DEFAULT_LOCALE),
  // Snapshot of the canonical (default-locale) source's per-field content hashes, captured when this
  // translation was created or last refreshed. Compared against the source's live hashes to flag stale
  // translations in the editor. Null on the source row itself and on legacy/pre-feature rows (treated as "not stale").
  sourceContentHashes: text({ mode: "json" }).$type<SourceContentHashes | null>(),
}, (table) => ([
  // Index for filtering by status (published vs draft vs archived)
  index('cms_entry_status_idx').on(table.status),

  // Index for slug lookups (finding specific entries by slug)
  index('cms_entry_slug_idx').on(table.slug),

  // Was (collection, slug); now scoped by locale so each language has its own row.
  uniqueIndex('cms_entry_collection_slug_locale_unique').on(table.collection, table.slug, table.locale),

  // Listing queries: published entries for a collection in a locale.
  index('cms_entry_collection_locale_status_created_at_idx').on(
    table.collection,
    table.locale,
    table.status,
    table.createdAt,
  ),

  // Composite index for author + status (e.g., "my drafts")
  index('cms_entry_created_by_status_idx').on(table.createdBy, table.status),

  // Index for sorting by creation date (most recent entries)
  index('cms_entry_created_at_idx').on(table.createdAt),

  // Composite index for collection + status + created date (optimized listing with filters and sorting)
  index('cms_entry_collection_status_created_at_idx').on(table.collection, table.status, table.createdAt),

  // Composite index for collection + created date (optimized listing for admin dashboard)
  index('cms_entry_collection_created_at_idx').on(table.collection, table.createdAt),

  // Locale-scoped listing when the caller intentionally includes every status.
  index('cms_entry_collection_locale_created_at_idx').on(table.collection, table.locale, table.createdAt),

  // Index for featured image lookups
  index('cms_entry_featured_image_idx').on(table.featuredImageId),
]));

export const cmsNavigationItemTable = sqliteTable("cms_navigation_item", {
  ...commonColumns,
  id: text().primaryKey().$defaultFn(() => `cms_nav_${createRandomId()}`).notNull(),
  navigationKey: text().$type<CmsNavigationKey>().notNull(),
  parentId: text(),
  nodeType: text({
    enum: cmsNavigationNodeTypeTuple,
  }).$type<CmsNavigationNodeType>().notNull(),
  title: text().notNull(),
  // Per-locale overrides for `title`, keyed by locale (e.g. { es: "Documentación" }).
  // GROUP/header nodes have no linked entry to borrow a translated title from, so
  // the public tree overlays this for non-default locales; null = untranslated.
  titleTranslations: text({ mode: "json" }).$type<Partial<Record<Locale, string>>>(),
  // Iconify key the admin chose, e.g. "lucide:house". Null = the default icon for the node type.
  icon: text(),
  // The whole `<svg>` document, pinned at save time so the public render never calls the icon
  // service. Written only by `saveCmsNavigationTree`, which sanitizes it first, never by a client.
  iconBody: text({ mode: "json" }).$type<CmsIconBody>(),
  // CSS colour for this node's icon. Null keeps `currentColor`, which follows the text colour,
  // the hover state, and the theme; a value here opts the node out of all three.
  iconColor: text(),
  entryId: text().references(() => cmsEntryTable.id, { onDelete: "cascade" }),
  slugSegment: text(),
  resolvedPath: text(),
  sortOrder: integer().default(0).notNull(),
}, (table) => ([
  index("cms_navigation_item_site_sort_idx").on(table.navigationKey, table.sortOrder, table.createdAt),
  index("cms_navigation_item_parent_id_idx").on(table.parentId),
  uniqueIndex("cms_navigation_item_site_path_unique").on(table.navigationKey, table.resolvedPath),
  uniqueIndex("cms_navigation_item_site_parent_sort_order_unique").on(table.navigationKey, table.parentId, table.sortOrder),
  uniqueIndex("cms_navigation_item_site_entry_unique").on(table.navigationKey, table.entryId),
]));

export const cmsNavigationRedirectTable = sqliteTable("cms_navigation_redirect", {
  ...commonColumns,
  id: text().primaryKey().$defaultFn(() => `cms_red_${createRandomId()}`).notNull(),
  navigationKey: text().$type<CmsNavigationKey>().notNull(),
  fromPath: text().notNull(),
  toPath: text().notNull(),
  statusCode: integer().default(307).notNull(),
}, (table) => ([
  uniqueIndex("cms_navigation_redirect_site_from_path_unique").on(table.navigationKey, table.fromPath),
]));

export const cmsEntryVersionTable = sqliteTable("cms_entry_version", {
  ...commonColumns,
  id: text().primaryKey().$defaultFn(() => `cms_ver_${createRandomId()}`).notNull(),
  entryId: text().notNull().references(() => cmsEntryTable.id, { onDelete: 'cascade' }),
  versionNumber: integer().notNull(),
  ...cmsEntryCommonColumns,
}, (table) => ([
  index('cms_entry_version_entry_id_version_idx').on(table.entryId, table.versionNumber),
]));

// Junction table for many-to-many relationship between entries and media
export const cmsEntryMediaTable = sqliteTable("cms_entry_media", {
  ...commonColumns,
  id: text().primaryKey().$defaultFn(() => `cms_em_${createRandomId()}`).notNull(),
  entryId: text().notNull().references(() => cmsEntryTable.id, { onDelete: 'cascade' }),
  mediaId: text().notNull().references(() => cmsMediaTable.id, { onDelete: 'cascade' }),
  position: integer(),
  caption: text(),
}, (table) => ([
  // Index for finding all entries using a media item
  index('cms_entry_media_media_entry_idx').on(table.mediaId, table.entryId),
  // Unique index to prevent the same media from being attached to the same entry multiple times
  uniqueIndex('cms_entry_media_entry_media_unique').on(table.entryId, table.mediaId),
]));

export const cmsTagTable = sqliteTable("cms_tag", {
  ...commonColumns,
  id: text().primaryKey().$defaultFn(() => `ctag_${createRandomId()}`).notNull(),
  name: text().notNull(),
  slug: text().notNull(),
  description: text(),
  color: text(),
  // Language of this tag. Translations of one logical tag share `slug` and differ
  // by locale (mirrors cmsEntryTable). The shared default keeps existing rows valid.
  locale: text().$type<Locale>().notNull().default(DEFAULT_LOCALE),
  createdBy: text().notNull().references(() => userTable.id),
}, (table) => ([
  // Was global (name)/(slug); now scoped by locale so each language has its own row.
  uniqueIndex('cms_tag_name_locale_unique').on(table.name, table.locale),
  uniqueIndex('cms_tag_slug_locale_unique').on(table.slug, table.locale),
  index('cms_tag_locale_created_at_idx').on(table.locale, table.createdAt),
]));

// Junction table for many-to-many relationship between entries and tags
export const cmsEntryTagTable = sqliteTable("cms_entry_tag", {
  ...commonColumns,
  id: text().primaryKey().$defaultFn(() => `cet_${createRandomId()}`).notNull(),
  entryId: text().notNull().references(() => cmsEntryTable.id, { onDelete: 'cascade' }),
  tagId: text().notNull().references(() => cmsTagTable.id, { onDelete: 'cascade' }),
}, (table) => ([
  index('cms_entry_tag_tag_entry_idx').on(table.tagId, table.entryId),
  uniqueIndex('cms_entry_tag_unique').on(table.entryId, table.tagId),
]));
