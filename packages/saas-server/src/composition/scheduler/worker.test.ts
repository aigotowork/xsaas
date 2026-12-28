import { expect, test, vi } from "vitest";
import { collectionSlugs } from "@xsaas/app/config/cms-collections.ts";
import { SCHEDULED_JOB_TYPES } from "@xsaas/saas-server/modules/scheduler/jobs.ts";

vi.mock("server-only", () => ({}));
const effects = vi.hoisted(() => ({ publish: vi.fn(), purge: vi.fn(async () => ({ zone: "ok", workersCache: "ok" })) }));
vi.mock("../cms/index", () => { throw new Error("scheduler acquired full framework CMS graph"); });
vi.mock("../cms/authoring/publishing", () => ({ createApplicationCmsPublishingService: () => ({ publishScheduledCmsEntryIfDue: effects.publish }) }));
vi.mock("../cms/cache", () => ({ createApplicationCmsCacheService: () => ({ repurgeCmsCaches: effects.purge }) }));

import { createApplicationScheduledJobRunner } from "./worker";

test("native scheduled publishing and delayed purge use their own narrow capability", async () => {
  const runner = createApplicationScheduledJobRunner();
  expect(effects.publish).not.toHaveBeenCalled();
  const runAt = "2026-01-01T00:00:00.000Z";
  await runner.runScheduledJob({ type: SCHEDULED_JOB_TYPES.CMS_PUBLISH_ENTRY, runAt, payload: { entryId: "entry", planRevision: 2 } });
  expect(effects.publish).toHaveBeenCalledExactlyOnceWith({ entryId: "entry", planRevision: 2, scheduledAt: undefined });
  await runner.runScheduledJob({ type: SCHEDULED_JOB_TYPES.CMS_REPURGE, runAt, payload: { entries: [{ collection: collectionSlugs[0], slug: "current" }] } });
  expect(effects.purge).toHaveBeenCalledWith(expect.objectContaining({ entries: [{ collection: collectionSlugs[0], slug: "current" }] }));
  expect(effects.publish).toHaveBeenCalledTimes(1);
});
