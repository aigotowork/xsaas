/** @aiPurpose Define CMS status ordering and visual markers independently of localized labels. */
import { CMS_ENTRY_STATUS } from "@xsaas/saas-server/modules/cms/model/index.ts";

interface CmsEntryStatusConfig {
  value: string;
  color: string;
}

/** @aiPurpose Share publication-state ordering across CMS controls. @aiUsage Resolve visible labels through the CMS catalog. */
export const CMS_ENTRY_STATUS_CONFIG: CmsEntryStatusConfig[] = [
  {
    value: CMS_ENTRY_STATUS.DRAFT,
    color: "bg-gray-500",
  },
  {
    value: CMS_ENTRY_STATUS.PUBLISHED,
    color: "bg-green-500",
  },
  {
    value: CMS_ENTRY_STATUS.SCHEDULED,
    color: "bg-blue-500",
  },
  {
    value: CMS_ENTRY_STATUS.ARCHIVED,
    color: "bg-orange-500",
  },
] as const;

/** @aiPurpose Find the marker for a stored status. @aiUsage Unknown machine statuses keep their raw label and no marker. */
export function getStatusConfig(status: string): CmsEntryStatusConfig | undefined {
  return CMS_ENTRY_STATUS_CONFIG.find((config) => config.value === status);
}
