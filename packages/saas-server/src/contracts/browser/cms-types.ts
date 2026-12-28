/** @aiPurpose Describe browser CMS projections using native DTOs and committed-write feedback. */
import type { Locale } from "@xsaas/app/config/i18n/config.ts";
import type { CmsEntryLocaleSibling } from "@xsaas/saas-server/modules/cms/entry/index.ts";
import type { CmsCollectionListItem, GetCmsCollectionResult } from "@xsaas/saas-server/modules/cms/model/index.ts";
import type { CmsMediaService } from "@xsaas/saas-server/modules/cms/media/index.ts";
import type { CmsCachePurgeOutcome } from "@xsaas/saas-server/runtime/policy/cache/cache-purge.ts";
import type { CmsMutationReport } from "@xsaas/saas-server/modules/cms/cache/cms-mutation-report.ts";

export type CmsReported<Result> = Result & { cachePurge: CmsCachePurgeOutcome; cmsMutation?: CmsMutationReport };

export interface CmsEntryListRow extends CmsCollectionListItem {
  missingLocales: Locale[];
  translationGroupSize: number;
}

export type CmsMediaPage = Awaited<ReturnType<CmsMediaService["listCmsMedia"]>>;
export type CmsMediaDetails = Awaited<ReturnType<CmsMediaService["getCmsMediaDetails"]>>;
export type CmsMediaPickerPage = Awaited<ReturnType<CmsMediaService["listCmsMediaForPicker"]>>;

export interface CmsEntryEditorContext {
  entry: GetCmsCollectionResult;
  siblings: CmsEntryLocaleSibling[];
  navigationPublicUrl: string | null;
}
