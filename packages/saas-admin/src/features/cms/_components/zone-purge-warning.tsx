/** @aiPurpose Retain CMS commit and cache-effect feedback through workspace navigation. */
"use client";
import { clientAdminCmsMessages } from "@xsaas/app/generated/i18n/messages.ts";

import { createContext, useCallback, useContext, useState, type ReactNode } from "react";
import { Alert, App } from "antd";
import { useMessages } from "@xsaas/i18n/client.ts";
import type { CmsMutationReport } from "@xsaas/saas-server/modules/cms/cache/cms-mutation-report.ts";
import { EDGE_HTML_CACHE_TTL_MINUTES, EDGE_HTML_CACHE_ZONE_PURGED_TTL_MINUTES } from "@xsaas/saas-server/runtime/policy/cache/cache-control.ts";
import { CMS_PURGE_STATUS, type CmsCachePurgeOutcome } from "@xsaas/saas-server/runtime/policy/cache/cache-purge.ts";

// One id, so that a run of saves shows one warning and not a stack of copies.
const CMS_PURGE_WARNING_TOAST_ID = "cms-zone-purge-missing";
const CMS_PURGE_WARNING_DURATION_SECONDS = 6;
const CMS_PURGE_WARNING = {
  ZONE_FAILED: "zone_failed",
  WORKERS_CACHE_FAILED: "workers_cache_failed",
  ZONE_UNCONFIGURED: "zone_unconfigured",
} as const;

const CmsWriteWarningContext = createContext<((warning: CmsWriteWarning | null) => void) | null>(null);

/** @aiPurpose Retain the latest CMS post-commit warning across page transitions. @aiUsage Wrap CMS route content once beneath AdminConsoleProvider. */
export function CmsWriteFeedback({ children }: { children: ReactNode }) {
  const [warning, setWarning] = useState<CmsWriteWarning | null>(null);
  return (
    <CmsWriteWarningContext.Provider value={setWarning}>
      {warning ? <Alert className="m-4" type="warning" showIcon message={warning.title} description={warning.description} /> : null}
      {children}
    </CmsWriteWarningContext.Provider>
  );
}

/** @aiPurpose Distinguish durable content writes from failed or unconfigured follow-up effects. @aiUsage Pass the original action result after a successful CMS mutation. */
export function useWarnAfterCmsWrite() {
  const t = useMessages(clientAdminCmsMessages);
  const { notification } = App.useApp();
  const retainWarning = useContext(CmsWriteWarningContext);

  return useCallback((write?: CmsWriteResult): void => {
    let warning: CmsWriteWarning | null = null;
    if (write?.postCommitFailed || hasCmsPostCommitFailure(write?.cmsMutation)) {
      warning = { title: t.postCommitFailedTitle(), description: t.postCommitFailedDescription() };
    } else {
      const kind = selectCmsPurgeWarning(write?.cachePurge);
      if (kind !== null) {
        const warnings = {
          [CMS_PURGE_WARNING.ZONE_FAILED]: {
            title: t.zoneFailedTitle(),
            description: t.zoneFailedDescription( { minutes: EDGE_HTML_CACHE_ZONE_PURGED_TTL_MINUTES }),
          },
          [CMS_PURGE_WARNING.WORKERS_CACHE_FAILED]: {
            title: t.workersFailedTitle(), description: t.workersFailedDescription(),
          },
          [CMS_PURGE_WARNING.ZONE_UNCONFIGURED]: {
            title: t.zoneUnconfiguredTitle(),
            description: t.zoneUnconfiguredDescription( { minutes: EDGE_HTML_CACHE_TTL_MINUTES }),
          },
        };
        warning = warnings[kind];
      }
    }
    retainWarning?.(warning);
    if (warning) {
      notification.warning({
        key: CMS_PURGE_WARNING_TOAST_ID,
        message: warning.title,
        description: warning.description,
        duration: CMS_PURGE_WARNING_DURATION_SECONDS,
        placement: "bottomRight",
      });
    } else {
      notification.destroy(CMS_PURGE_WARNING_TOAST_ID);
    }
  }, [t.format, notification, retainWarning]);
}

/** @aiPurpose Detect failures after content has committed. @aiUsage Keep accepted background work distinct from failed effects. */
export function hasCmsPostCommitFailure(report?: CmsMutationReport): boolean {
  return report !== undefined && Object.values(report.effects).some((status) =>
    status === "failed" || status === "skipped_dependency",
  );
}

/** @aiPurpose Select the highest-priority cache warning. @aiUsage A failed purge takes priority over missing optional configuration. */
export function selectCmsPurgeWarning(cachePurge?: CmsCachePurgeOutcome): CmsPurgeWarning | null {
  if (cachePurge?.zone === CMS_PURGE_STATUS.FAILED) {
    return CMS_PURGE_WARNING.ZONE_FAILED;
  }

  if (cachePurge?.workersCache === CMS_PURGE_STATUS.FAILED) {
    return CMS_PURGE_WARNING.WORKERS_CACHE_FAILED;
  }

  if (cachePurge?.zone === CMS_PURGE_STATUS.UNCONFIGURED) {
    return CMS_PURGE_WARNING.ZONE_UNCONFIGURED;
  }

  return null;
}

type CmsPurgeWarning = typeof CMS_PURGE_WARNING[keyof typeof CMS_PURGE_WARNING];

interface CmsWriteResult {
  cachePurge?: CmsCachePurgeOutcome;
  cmsMutation?: CmsMutationReport;
  postCommitFailed?: boolean;
}

interface CmsWriteWarning {
  title: string;
  description: string;
}
