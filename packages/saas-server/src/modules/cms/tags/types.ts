import type { CmsTag, CmsStatusFilter } from "@xsaas/saas-server/modules/cms/model/index.ts";
import { z } from "@xsaas/saas-server/contracts/validation.ts";

import type { Locale } from "@xsaas/app/config/i18n/config.ts";

import type {
  createCmsTagParamsSchema,
  createCmsTagTranslationParamsSchema,
  deleteCmsTagParamsSchema,
  updateCmsTagParamsSchema,
} from "@xsaas/saas-server/modules/cms/tags/schemas.ts";

export type GetCmsTagsParams = {
  locale?: Locale;
  // Count only the published blog posts in `locale`; otherwise count every tagged entry.
  countPublishedPosts?: boolean;
};

export type GetCmsEntriesByTagIdParams = {
  tagId: string;
  status?: CmsStatusFilter;
};

export type CreateCmsTagParams = z.output<typeof createCmsTagParamsSchema>;

export type UpdateCmsTagParams = z.output<typeof updateCmsTagParamsSchema>;

export type DeleteCmsTagParams = z.output<typeof deleteCmsTagParamsSchema>;

export type CreateCmsTagTranslationParams = Omit<
  z.output<typeof createCmsTagTranslationParamsSchema>,
  "autoTranslate"
> & {
  autoTranslate?: boolean;
};

export type CmsEntryTagsForDisplay = Array<{ tag: CmsTag }>;
