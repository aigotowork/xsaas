import "server-only";
import { getDB } from "@xsaas/saas-cloudflare/database/index.ts";
import { CMS_ENABLED } from "@xsaas/app/config/cms.ts";
import { assertCmsEnabled } from "@xsaas/saas-server/modules/cms/cms-capability.ts";
import { createCmsPublishingService, createCmsScheduledPublisher, type CmsPublishSchedule, type CmsPublishingService, type CmsScheduledPublisher } from "@xsaas/saas-server/modules/cms/publishing/index.ts";
import { createCmsEntryRepo } from "@xsaas/saas-server/modules/cms/repository/index.ts";
import { SCHEDULED_JOB_TYPES } from "@xsaas/saas-server/modules/scheduler/jobs.ts";
import { createApplicationSchedulerService } from "../../scheduler/index";
import { createApplicationCmsVersionHistory } from "./history";
import { createApplicationCmsCacheService } from "../cache";
import { createApplicationCmsSearchService } from "../search";
export function createApplicationCmsPublishSchedule(): CmsPublishSchedule {
  return {
    schedule: (input) => createApplicationSchedulerService().scheduleJob({ type: SCHEDULED_JOB_TYPES.CMS_PUBLISH_ENTRY, ...input }),
    remove: (input) => createApplicationSchedulerService().deleteScheduledJobs({ type: SCHEDULED_JOB_TYPES.CMS_PUBLISH_ENTRY, ...input }),
  };
}
export function createApplicationCmsPublishingService(): CmsPublishingService & CmsScheduledPublisher {
  const store = createCmsEntryRepo({ db: () => getDB() });
  const publishing = createCmsPublishingService({ store, assertCmsEnabled, schedule: createApplicationCmsPublishSchedule(), cache: createApplicationCmsCacheService(), search: createApplicationCmsSearchService(), history: createApplicationCmsVersionHistory(), now: () => new Date() });
  return { ...publishing, ...createCmsScheduledPublisher({ enabled: CMS_ENABLED, store, publishing, now: () => new Date() }) };
}
