/** @aiPurpose Display localized CMS publication status using the shared status configuration. */
"use client";
import { clientAdminCmsMessages } from "@xsaas/app/generated/i18n/messages.ts";

import { Tag } from "antd";
import { useMessages } from "@xsaas/i18n/client.ts";
import { getStatusConfig } from "@xsaas/saas-server/modules/cms/configuration/cms-entry-status-config.ts";

/** @aiPurpose Label publication status in CMS tables and workbenches. @aiUsage Pass the stored status and optional explanatory title. */
export function CmsEntryStatusBadge({ status, className, title }: CmsEntryStatusBadgeProps) {
  const t = useMessages(clientAdminCmsMessages);
  const statusConfig = getStatusConfig(status);

  return (
    <Tag className={className} title={title}>
      <span className="inline-flex items-center gap-2">
        {statusConfig && <span className={`h-2 w-2 rounded-full ${statusConfig.color}`} />}
        <span>{getCmsStatusLabel({ status, translate: t.format })}</span>
      </span>
    </Tag>
  );
}

/** @aiPurpose Resolve publication labels without translating unknown machine values. @aiUsage Share status copy across CMS filters and object summaries. */
export function getCmsStatusLabel({
  status,
  translate,
}: {
  status: string;
  translate: (key: "statusDraft" | "statusPublished" | "statusScheduled" | "statusArchived") => string;
}): string {
  switch (status) {
    case "draft":
      return translate("statusDraft");
    case "published":
      return translate("statusPublished");
    case "scheduled":
      return translate("statusScheduled");
    case "archived":
      return translate("statusArchived");
    default:
      return status;
  }
}

interface CmsEntryStatusBadgeProps {
  status: string;
  className?: string;
  /** Native tooltip, for callers that need to spell out what the status means in their context. */
  title?: string;
}
