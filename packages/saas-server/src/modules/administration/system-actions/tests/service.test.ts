/** @aiPurpose Verify maintenance outcomes and provider isolation with native injected capabilities. */
import { expect, test, vi } from "vitest";
import { collectionSlugs } from "@xsaas/app/config/cms-collections.ts";
import { CMS_PURGE_STATUS, type CmsCachePurgeOutcome } from "@xsaas/saas-server/runtime/policy/cache/cache-purge.ts";
import { EDGE_HTML_ZONE_PURGE_OUTCOME } from "@xsaas/saas-server/runtime/policy/cache/edge-html-cache.ts";
import { MARKDOWN_PAGE_CACHE_PREFIX, VINEXT_CACHE_PREFIX } from "@xsaas/saas-server/runtime/policy/cache/kv-prefixes.ts";
import { ActionError } from "@xsaas/saas-server/contracts/action-error.ts";
import { getTranslator } from "@xsaas/i18n/translator.ts";
import { createAdminSystemActions, formatAdminSystemActionFeedback, localizeAdminSystemActionError, type AdminSystemDependencies } from "../index";

vi.mock("server-only", () => ({}));

test("separate services purge only their own page namespaces and count actual deletions", async () => {
  const first = fixture();
  const second = fixture();
  first.ports.pageCache.deleteByPrefix.mockResolvedValueOnce(2).mockResolvedValueOnce(3);
  second.ports.pageCache.deleteByPrefix.mockResolvedValue(0);
  expect(await first.service.purgeKvPageCaches()).toMatchObject({ deletedKeyCount: 5, presentation: { params: { count: 5 } } });
  expect(first.ports.pageCache.deleteByPrefix.mock.calls.map(([input]) => input.prefix)).toEqual([VINEXT_CACHE_PREFIX, MARKDOWN_PAGE_CACHE_PREFIX]);
  expect(second.ports.pageCache.deleteByPrefix).not.toHaveBeenCalled();
  expect(await second.service.purgeKvPageCaches()).toMatchObject({ deletedKeyCount: 0 });
});

test.each([EDGE_HTML_ZONE_PURGE_OUTCOME.FAILED, EDGE_HTML_ZONE_PURGE_OUTCOME.UNCONFIGURED])("local HTML deletion remains visible when other-colo purge is %s", async (zonePurge) => {
  const { ports, service } = fixture();
  ports.publicPages.listPathnames.mockResolvedValue(["/public"]);
  ports.edgeCache.purgePages.mockResolvedValue({ deletedCount: 7, zonePurge });
  const result = await service.purgeEdgeHtmlCache();
  expect(result).toMatchObject({ deletedKeyCount: 7, partial: true, zonePurge, presentation: { zonePurge, params: { count: 7 } } });
  expect(ports.edgeCache.purgePages).toHaveBeenCalledExactlyOnceWith({ pathnames: ["/public"], subtreePathnames: ["/"] });
});

test("missing configuration and runtime support refuse before external purge", async () => {
  const { ports, service } = fixture();
  ports.zoneCache.getConfig.mockResolvedValue(null);
  expect(await service.getAvailability()).toEqual({ purgeCloudflareCdnCache: false });
  await expect(service.purgeCloudflareCdnCache()).rejects.toMatchObject({ code: "PRECONDITION_FAILED" });
  expect(ports.zoneCache.purgeEverything).not.toHaveBeenCalled();
  ports.workersCache.isAvailable.mockReturnValue(false);
  await expect(service.purgeWorkersCdnCache()).rejects.toMatchObject({ code: "PRECONDITION_FAILED" });
  expect(ports.workersCache.purgeEverything).not.toHaveBeenCalled();
});

test("CMS refuses before work when disabled and retains both post-commit purge warnings", async () => {
  const { ports, service } = fixture();
  ports.cms.assertEnabled.mockImplementationOnce(() => {
    throw new ActionError("PRECONDITION_FAILED", "CMS disabled");
  });
  await expect(service.rebuildSearchIndexes(undefined)).rejects.toMatchObject({ code: "PRECONDITION_FAILED" });
  expect(ports.cms.searchableCollections).not.toHaveBeenCalled();
  expect(ports.cms.rebuildSearchIndex).not.toHaveBeenCalled();
  expect(ports.cms.invalidateSearch).not.toHaveBeenCalled();
  ports.cms.invalidateAll.mockResolvedValue({ zone: CMS_PURGE_STATUS.FAILED, workersCache: CMS_PURGE_STATUS.FAILED });
  const result = await service.clearCmsCache();
  expect(result).toMatchObject({ partial: true, presentation: { key: "cmsCleared", notes: ["cmsZoneFailed", "cmsWorkersFailed"] } });
  const t = await getTranslator({ locale: "zh", namespace: "Client.Admin.SystemFeedback" });
  const original = result.message;
  expect(formatAdminSystemActionFeedback({ result, t })).not.toBe(original);
  expect(result.message).toBe(original);
});

test("a rebuild completes before invalidation and leaves a failed rebuild visible", async () => {
  const { ports, service } = fixture();
  const collection = collectionSlugs[0];
  const events: string[] = [];
  ports.cms.rebuildSearchIndex.mockImplementation(async () => {
    events.push("rebuild");
  });
  ports.cms.invalidateSearch.mockImplementation(async () => { events.push("invalidate"); return { zone: CMS_PURGE_STATUS.OK, workersCache: CMS_PURGE_STATUS.OK }; });
  await service.rebuildSearchIndexes(collection);
  expect(events).toEqual(["rebuild", "invalidate"]);
  ports.cms.rebuildSearchIndex.mockRejectedValueOnce(new Error("D1 unavailable"));
  await expect(service.rebuildSearchIndexes(collection)).rejects.toThrow("D1 unavailable");
  expect(ports.cms.invalidateSearch).toHaveBeenCalledTimes(1);
});

test("provider refusal retains machine details and only the browser formatter localizes it", async () => {
  const { ports, service } = fixture();
  ports.zoneCache.getConfig.mockResolvedValue({ zoneId: "configured-zone" });
  ports.zoneCache.purgeEverything.mockRejectedValue(new Error("provider refused"));
  const error: unknown = await service.purgeCloudflareCdnCache().catch((failure: unknown) => failure);
  expect(error).toMatchObject({ code: "INTERNAL_SERVER_ERROR", message: expect.stringContaining("provider refused") });
  const t = await getTranslator({ locale: "zh", namespace: "Client.Admin.SystemFeedback" });
  expect(localizeAdminSystemActionError({ error, t })).toMatchObject({ code: "INTERNAL_SERVER_ERROR" });
  expect(error).toMatchObject({ message: expect.stringContaining("provider refused") });
  expect(ports.zoneCache.purgeEverything).toHaveBeenCalledExactlyOnceWith({ zoneId: "configured-zone" });
});

function fixture() {
  const outcome: CmsCachePurgeOutcome = { zone: CMS_PURGE_STATUS.OK, workersCache: CMS_PURGE_STATUS.OK };
  const ports = {
    pageCache: { deleteByPrefix: vi.fn<AdminSystemDependencies["pageCache"]["deleteByPrefix"]>().mockResolvedValue(0) },
    workersCache: { isAvailable: vi.fn(() => true), purgeEverything: vi.fn<AdminSystemDependencies["workersCache"]["purgeEverything"]>().mockResolvedValue({ success: true, errors: [] }) },
    zoneCache: { isConfigured: vi.fn(async () => false), getConfig: vi.fn<AdminSystemDependencies["zoneCache"]["getConfig"]>().mockResolvedValue(null), purgeEverything: vi.fn<AdminSystemDependencies["zoneCache"]["purgeEverything"]>() },
    publicPages: { listPathnames: vi.fn(async () => [] as string[]) },
    edgeCache: { purgePages: vi.fn<AdminSystemDependencies["edgeCache"]["purgePages"]>() },
    cms: { assertEnabled: vi.fn(), searchableCollections: vi.fn(() => [...collectionSlugs]), isSearchEnabled: vi.fn(() => true), rebuildSearchIndex: vi.fn(async () => undefined),
      invalidateSearch: vi.fn<AdminSystemDependencies["cms"]["invalidateSearch"]>().mockResolvedValue(outcome), invalidateAll: vi.fn<AdminSystemDependencies["cms"]["invalidateAll"]>().mockResolvedValue(outcome) },
  } satisfies AdminSystemDependencies;
  return { ports, service: createAdminSystemActions(ports) };
}
