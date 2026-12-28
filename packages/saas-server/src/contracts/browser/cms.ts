/** @aiPurpose Declare private cms browser operations without publishing HTTP or credential endpoints. */
import { type } from "@orpc/contract";
import { browserOperation } from "@xsaas/saas-server/contracts/browser-operation.ts";
import { z } from "@xsaas/saas-server/contracts/validation.ts";
import { cmsEntryIdSchema, createCmsEntrySchema, createCmsEntryTranslationActionSchema, listCmsEntriesSchema, requiredCmsEntryIdSchema, updateCmsEntrySchema, cmsCollectionWorkspaceSchema, cmsEntryEditorSchema } from "@xsaas/saas-server/modules/cms/schemas/entry.schema.ts";
import { cmsTagIdSchema, createCmsTagActionSchema, createCmsTagTranslationActionSchema, updateCmsTagActionSchema } from "@xsaas/saas-server/modules/cms/schemas/tag.schema.ts";
import { parseCmsCustomIconSchema, searchCmsIconsSchema } from "@xsaas/saas-server/modules/cms/schemas/icons.schema.ts";
import { saveCmsNavigationTreeSchema, translateNavTitleSchema } from "@xsaas/saas-server/modules/cms/schemas/navigation.schema.ts";
import { cmsMediaBucketKeySchema, cmsMediaIdSchema, listCmsMediaSchema, updateCmsMediaSchema, listCmsMediaForPickerSchema, uploadImageSchema } from "@xsaas/saas-server/modules/cms/schemas/media.schema.ts";
import { cmsEntryVersionListSchema, cmsEntryVersionRefSchema } from "@xsaas/saas-server/modules/cms/schemas/version.schema.ts";
import type { CmsEntry, CmsMedia } from "@xsaas/saas-server/modules/cms/model/index.ts";
import type { Locale } from "@xsaas/app/config/i18n/config.ts";
import type { CmsService, CmsEntryService } from "@xsaas/saas-server/modules/cms/index.ts";

import type { CmsIconSearchGroup, parseUploadedSvgIcon } from "@xsaas/saas-server/modules/cms/icons/cms-icon-rules.ts";
import type { CmsReported, CmsEntryListRow, CmsMediaPage, CmsMediaDetails, CmsEntryEditorContext, CmsMediaPickerPage } from "./cms-types";

/** @aiPurpose Preserve native typed browser projections. @aiUsage Bind with implement; typed outputs are compile-time contracts, not runtime output validators. */
export const cmsContract = {
  listCmsEntries: browserOperation({ operationId: "listCmsEntries", serverAction: "cms", auth: "admin", capability: "cms", input: listCmsEntriesSchema, output: type<{ entries: CmsEntryListRow[]; totalCount: number }>() }),
  createCmsEntry: browserOperation({ operationId: "createCmsEntry", serverAction: "cms", auth: "admin", capability: "cms", input: createCmsEntrySchema, output: type<CmsReported<Awaited<ReturnType<CmsEntryService["createCmsEntry"]>>>>() }),
  updateCmsEntry: browserOperation({ operationId: "updateCmsEntry", serverAction: "cms", auth: "admin", capability: "cms", input: updateCmsEntrySchema, output: type<CmsReported<NonNullable<Awaited<ReturnType<CmsEntryService["updateCmsEntry"]>>>>>() }),
  deleteCmsEntry: browserOperation({ operationId: "deleteCmsEntry", serverAction: "cms", auth: "admin", capability: "cms", input: cmsEntryIdSchema, output: type<CmsReported<{ success: boolean }>>() }),
  createTranslation: browserOperation({ operationId: "createTranslation", serverAction: "cms", auth: "admin", capability: "cms", input: createCmsEntryTranslationActionSchema, output: type<CmsReported<Awaited<ReturnType<CmsEntryService["createCmsEntryTranslation"]>>>>() }),
  retranslateTranslation: browserOperation({ operationId: "retranslateTranslation", serverAction: "cms", auth: "admin", capability: "cms", input: requiredCmsEntryIdSchema, output: type<CmsReported<CmsEntry>>() }),
  markTranslationReviewed: browserOperation({ operationId: "markTranslationReviewed", serverAction: "cms", auth: "admin", capability: "cms", input: requiredCmsEntryIdSchema, output: type<CmsEntry>() }),
  generateSeoDescription: browserOperation({ operationId: "generateSeoDescription", serverAction: "cms", auth: "admin", capability: "cms", input: requiredCmsEntryIdSchema, output: type<{ description: string }>() }),
  listCmsTags: browserOperation({ operationId: "listCmsTags", serverAction: "cms", auth: "admin", capability: "cms", input: z.void(), output: type<Awaited<ReturnType<CmsService["tags"]["getFreshCmsTags"]>>>() }),
  createCmsTag: browserOperation({ operationId: "createCmsTag", serverAction: "cms", auth: "admin", capability: "cms", input: createCmsTagActionSchema, output: type<CmsReported<Awaited<ReturnType<CmsService["tags"]["createCmsTag"]>>>>() }),
  updateCmsTag: browserOperation({ operationId: "updateCmsTag", serverAction: "cms", auth: "admin", capability: "cms", input: updateCmsTagActionSchema, output: type<CmsReported<NonNullable<Awaited<ReturnType<CmsService["tags"]["updateCmsTag"]>>>>>() }),
  deleteCmsTag: browserOperation({ operationId: "deleteCmsTag", serverAction: "cms", auth: "admin", capability: "cms", input: cmsTagIdSchema, output: type<CmsReported<{ success: boolean }>>() }),
  createTagTranslation: browserOperation({ operationId: "createTagTranslation", serverAction: "cms", auth: "admin", capability: "cms", input: createCmsTagTranslationActionSchema, output: type<CmsReported<Awaited<ReturnType<CmsService["tags"]["createCmsTagTranslation"]>>>>() }),
  saveCmsNavigationTree: browserOperation({ operationId: "saveCmsNavigationTree", serverAction: "cms", auth: "admin", capability: "cms", input: saveCmsNavigationTreeSchema, output: type<CmsReported<Awaited<ReturnType<CmsService["navigation"]["saveCmsNavigationTree"]>>>>() }),
  translateNavTitle: browserOperation({ operationId: "translateNavTitle", serverAction: "cms", auth: "admin", capability: "cms", input: translateNavTitleSchema, output: type<{ translations: Partial<Record<Locale, string>>; aiTranslated: boolean }>() }),
  searchCmsIcons: browserOperation({ operationId: "searchCmsIcons", serverAction: "cms", auth: "admin", capability: "cms", rateLimit: "CMS_ICON_PICKER", rateLimitKey: "user", input: searchCmsIconsSchema, output: type<{ groups: CmsIconSearchGroup[] }>() }),
  parseCmsCustomIcon: browserOperation({ operationId: "parseCmsCustomIcon", serverAction: "cms", auth: "admin", capability: "cms", rateLimit: "CMS_ICON_PICKER", rateLimitKey: "user", input: parseCmsCustomIconSchema, output: type<{ key: string; icon: ReturnType<typeof parseUploadedSvgIcon>; svg: string }>() }),
  listCmsMedia: browserOperation({ operationId: "listCmsMedia", serverAction: "cms", auth: "admin", capability: "cms", input: listCmsMediaSchema, output: type<CmsMediaPage>() }),
  getCmsMediaDetails: browserOperation({ operationId: "getCmsMediaDetails", serverAction: "cms", auth: "admin", capability: "cms", input: cmsMediaIdSchema, output: type<CmsMediaDetails>() }),
  updateCmsMedia: browserOperation({ operationId: "updateCmsMedia", serverAction: "cms", auth: "admin", capability: "cms", input: updateCmsMediaSchema, output: type<CmsReported<{ success: boolean; media: CmsMedia | undefined }>>() }),
  getCmsMediaByBucketKey: browserOperation({ operationId: "getCmsMediaByBucketKey", serverAction: "cms", auth: "admin", capability: "cms", input: cmsMediaBucketKeySchema, output: type<Array<Pick<CmsMedia, "id" | "fileName" | "bucketKey" | "alt" | "width" | "height">>>() }),
  deleteCmsMedia: browserOperation({ operationId: "deleteCmsMedia", serverAction: "cms", auth: "admin", capability: "cms", rateLimit: "SETTINGS", rateLimitKey: "user", input: cmsMediaIdSchema, output: type<CmsReported<{ success: boolean }>>() }),
  getCmsEntryVersions: browserOperation({ operationId: "getCmsEntryVersions", serverAction: "cms", auth: "admin", capability: "cms", input: cmsEntryVersionListSchema, output: type<Awaited<ReturnType<CmsEntryService["getCmsEntryVersions"]>>>() }),
  getCmsEntryVersionCount: browserOperation({ operationId: "getCmsEntryVersionCount", serverAction: "cms", auth: "admin", capability: "cms", input: cmsEntryVersionListSchema, output: type<number>() }),
  revertCmsEntryVersion: browserOperation({ operationId: "revertCmsEntryVersion", serverAction: "cms", auth: "admin", capability: "cms", input: cmsEntryVersionRefSchema, output: type<CmsReported<Awaited<ReturnType<CmsEntryService["revertCmsEntryToVersion"]>>>>() }),
  deleteCmsEntryVersion: browserOperation({ operationId: "deleteCmsEntryVersion", serverAction: "cms", auth: "admin", capability: "cms", input: cmsEntryVersionRefSchema, output: type<{ success: boolean }>() }),
  getCmsCollectionContext: browserOperation({ operationId: "getCmsCollectionContext", serverAction: "cms", auth: "admin", capability: "cms", input: cmsCollectionWorkspaceSchema, output: type<{ navigationEntrySlugs: string[] }>() }),
  getCmsEntryEditor: browserOperation({ operationId: "getCmsEntryEditor", serverAction: "cms", auth: "admin", capability: "cms", input: cmsEntryEditorSchema, output: type<CmsEntryEditorContext | null>() }),
  listCmsMediaForPicker: browserOperation({ operationId: "listCmsMediaForPicker", serverAction: "cms", auth: "admin", capability: "cms", input: listCmsMediaForPickerSchema, output: type<CmsMediaPickerPage>() }),
  uploadImage: browserOperation({ operationId: "uploadImage", serverAction: "cms", auth: "admin", capability: "cms", rateLimit: "UPLOAD", input: uploadImageSchema, output: type<{ success: boolean; url: string; key: string; mediaId: string }>() }),
};
