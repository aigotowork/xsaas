import { Hono } from "hono";
import { afterEach, expect, test, vi } from "vitest";
import { ADMIN_API_BASE_PATH } from "@xsaas/app/config/constants.ts";
import { createContractRoutes } from "@xsaas/saas-server/runtime/http/runtime/contracts/contract-routes.ts";
import { createAdminOperation } from "@xsaas/saas-server/runtime/http/admin/operation.ts";
import type { ApiEnv } from "@xsaas/saas-server/runtime/http/types.ts";
import { collectionSlugs } from "@xsaas/app/config/cms-collections.ts";
import { CMS_ENTRY_STATUS } from "@xsaas/saas-server/modules/cms/model/index.ts";
import { adminCmsPublishResultSchema } from "@xsaas/saas-server/modules/api/schemas/admin.schema.ts";
const { publishCmsEntryNowMock } = vi.hoisted(() => ({ publishCmsEntryNowMock: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("@xsaas/saas-server/runtime/http/runtime/operation-trace.ts", () => ({
  traceApiOperation: async ({ guard, next }: {
    guard: () => Promise<unknown>;
    next: () => Promise<void>;
  }) => {
    await guard();
    await next();
  },
}));
const { adminCmsRouter } = await import("./cms");
const app = new Hono<ApiEnv>().basePath(ADMIN_API_BASE_PATH);
const adminOperation = createAdminOperation({
  createIdentity: () => ({ assertPrincipal: vi.fn().mockResolvedValue({ userId: "admin" }), assertAnyPrincipal: vi.fn(), isLiveAdmin: vi.fn() }),
  readCookieSession: async () => null,
  isLiveAdmin: async () => false,
  createAnalyticsAttribution: () => async () => ({ sourceSurface: "rest", contextId: null }),
});
app.route("/", createContractRoutes({ router: adminCmsRouter, basePath: ADMIN_API_BASE_PATH, guard: adminOperation, createContext: () => ({ cms: { listAdminCmsEntries: vi.fn(), publishCmsEntryNow: publishCmsEntryNowMock } }) }));
const { reportCmsContentCommitted, reportCmsEffect } = await import("@xsaas/saas-server/modules/cms/cache/cms-cache-purge-report.ts");
const ENTRY = {
  id: "entry_to_publish",
  collection: collectionSlugs[0],
  slug: "entry",
  title: "Entry",
  status: CMS_ENTRY_STATUS.PUBLISHED,
  locale: null,
  publishedAt: new Date("2026-01-01T00:00:00.000Z"),
  updatedAt: new Date("2026-01-01T00:00:00.000Z"),
};
afterEach(() => {
  vi.clearAllMocks();
});
test.each(["ok", "failed"] as const)("publish reports committed content with search=%s", async (status) => {
  publishCmsEntryNowMock.mockImplementation(async () => {
    reportCmsContentCommitted();
    reportCmsEffect({ effect: "search", status });
    return ENTRY;
  });
  const response = await app.request(`${ADMIN_API_BASE_PATH}/cms/entries/${ENTRY.id}/publish`, { method: "POST" });
  const body: unknown = await response.json();
  expect(response.status).toBe(200);
  expect(publishCmsEntryNowMock).toHaveBeenCalledExactlyOnceWith({ entryId: ENTRY.id });
  expect(adminCmsPublishResultSchema.parse(body)).toEqual({
    ...ENTRY,
    publishedAt: ENTRY.publishedAt.toISOString(),
    updatedAt: ENTRY.updatedAt.toISOString(),
    cmsMutation: { commit: "committed", effects: { search: status } },
  });
  expect(body).not.toHaveProperty("cachePurge");
});
test("an unchanged publication returns the entry without claiming a new commit", async () => {
  publishCmsEntryNowMock.mockResolvedValue(ENTRY);
  const response = await app.request(`${ADMIN_API_BASE_PATH}/cms/entries/${ENTRY.id}/publish`, { method: "POST" });
  const body: unknown = await response.json();
  expect(response.status).toBe(200);
  expect(publishCmsEntryNowMock).toHaveBeenCalledExactlyOnceWith({ entryId: ENTRY.id });
  expect(body).not.toHaveProperty("cmsMutation");
});
