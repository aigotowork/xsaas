import type { CmsEntry } from "@xsaas/saas-server/modules/cms/model/index.ts";
import "server-only";

import { CMS_ENTRY_STATUS } from "@xsaas/saas-server/modules/cms/model/index.ts";

import { reportCmsContentCommitted } from "@xsaas/saas-server/modules/cms/cache/cms-cache-purge-report.ts";
import { PUBLISH_STATE_CHANGES } from "@xsaas/saas-server/modules/cms/cache/cms-invalidation-scopes.ts";

import type { CmsScheduledPublisher, CmsScheduledDependencies } from "../contracts";
export function createCmsScheduledPublisher({ enabled, store, publishing: { finalizePublishedEntry }, now: clock }: CmsScheduledDependencies): CmsScheduledPublisher {
  /** Completes the current due plan; retries reconcile its effects without another content write. */
  async function publishScheduledCmsEntryIfDue({
    entryId,
    planRevision,
    scheduledAt,
    now = clock(),
  }: {
    entryId: string;
    planRevision?: number;
    scheduledAt?: string;
    now?: Date;
  }): Promise<CmsEntry | null> {
    if (!enabled) {
      return null;
    }
    const entry = await store.findEntry({ id: entryId });
    if (!entry || !entry.publishedAt) {
      return null;
    }
    const decision = selectCmsScheduledPublish({ entry, planRevision, scheduledAt, now });
    if (decision === "skip") {
      return null;
    }

    let publishedEntry = entry;
    if (decision === "publish") {
      const updatedEntry = await store.publishCompareAndSet({ entry, matchPublishedAt: true });
      if (!updatedEntry) {
        return null;
      }
      publishedEntry = updatedEntry;
    }

    reportCmsContentCommitted();
    // A retry cannot infer which cache steps its earlier attempt completed.
    const succeeded = await finalizePublishedEntry({
      entry: publishedEntry,
      publishStateChange: decision === "publish" ? PUBLISH_STATE_CHANGES.PUBLISHED : null,
    });
    if (!succeeded) {
      throw new Error("CMS scheduled publication committed; effects need retry");
    }
    return publishedEntry;
  }

  return { publishScheduledCmsEntryIfDue };
}

/** Deployment changes do not invalidate a plan. Matching overdue plans deliberately catch up. */
export function selectCmsScheduledPublish({
  entry,
  planRevision,
  scheduledAt,
  now,
}: {
  entry: Pick<CmsEntry, "status" | "publishedAt" | "updateCounter">;
  planRevision?: number;
  scheduledAt?: string;
  now: Date;
}): "publish" | "reconcile" | "skip" {
  // Untokened legacy messages cannot prove which plan they represent; resave to issue a new plan.
  if (planRevision === undefined || !Number.isSafeInteger(planRevision) || planRevision < 0
    || !scheduledAt || !entry.publishedAt
    || entry.publishedAt.getTime() !== Date.parse(scheduledAt)
    || entry.publishedAt > now) {
    return "skip";
  }
  const revision = entry.updateCounter ?? 0;
  if (entry.status === CMS_ENTRY_STATUS.SCHEDULED && revision === planRevision) {
    return "publish";
  }
  if (entry.status === CMS_ENTRY_STATUS.PUBLISHED && revision === planRevision + 1) {
    return "reconcile";
  }
  return "skip";
}
