import { fixtureRouterClient } from "@xsaas/app/tests/fixtures/contract-action-implementation.ts";
import { afterEach, describe, expect, test, vi } from "vitest";

import { CACHE_TAGS } from "@xsaas/saas-server/runtime/policy/cache/cache-tags.ts";
import type { WorkersCachePurgeOutcome } from "@xsaas/saas-server/runtime/policy/cache/cache-purge.ts";

const {
  getCloudflareContextMock,
  getDBMock,
  invalidateCmsEntriesMock,
  purgeWorkersCacheAfterWriteMock,
  requireAdminMock,
  syncCmsEntrySearchMock,
} = vi.hoisted(() => ({
  getCloudflareContextMock: vi.fn(),
  getDBMock: vi.fn(),
  invalidateCmsEntriesMock: vi.fn(),
  purgeWorkersCacheAfterWriteMock: vi.fn(async (): Promise<WorkersCachePurgeOutcome> => "ok"),
  requireAdminMock: vi.fn(),
  syncCmsEntrySearchMock: vi.fn(),
}));

const capability = vi.hoisted(() => ({ enabled: true }));
const registeredActions: Array<(args: { parsedInput: unknown }) => unknown> = [];

vi.mock("@xsaas/app/config/cms.ts", () => ({
  get CMS_ENABLED() {
    return capability.enabled;
  },
}));

vi.mock("server-only", () => ({}));

vi.mock("@xsaas/saas-cloudflare/database/index.ts", () => ({
  getDB: getDBMock,
}));

vi.mock("@xsaas/saas-server/composition/identity/current-session.ts", () => ({
  requireAdmin: requireAdminMock,
}));

vi.mock("@xsaas/saas-cloudflare/runtime/cloudflare-context.ts", () => ({
  getCloudflareContext: getCloudflareContextMock,
}));

vi.mock("@xsaas/saas-cloudflare/runtime/with-rate-limit.ts", () => ({
  RATE_LIMITS: { SETTINGS: { limit: 1, window: "1 minute" } },
  withRateLimit: vi.fn((callback: () => unknown) => callback()),
}));

const actionClientMock = {
  action: (handler: (args: { parsedInput: unknown }) => unknown) => {
    registeredActions.push(handler);
    return (input?: unknown) => handler({ parsedInput: input });
  },
  inputSchema() {
    return actionClientMock;
  },
  metadata() {
    return actionClientMock;
  },
};

vi.mock("@xsaas/saas-vinext/actions/safe-action.ts", () => ({
  actionClient: actionClientMock,
}));

vi.mock("@xsaas/saas-server/composition/cms/media/library.ts", async () => {
  const [{ createCmsMediaService }, { createCmsMediaRepo }] = await Promise.all([
    import("@xsaas/saas-server/modules/cms/media/service.ts"), import("@xsaas/saas-server/modules/cms/repository/index.ts"),
  ]);
  return { createApplicationCmsMediaService: () => {
    let bucket: { delete(key: string): Promise<void> };
    return createCmsMediaService({
      store: createCmsMediaRepo({ db: getDBMock }), assertCmsEnabled: () => {},
      tracker: { syncEntryMediaRelationships: async () => {} },
      cache: { invalidateCmsEntries: invalidateCmsEntriesMock }, search: { syncCmsEntrySearch: syncCmsEntrySearchMock },
      purgeWorkersCacheAfterWrite: purgeWorkersCacheAfterWriteMock,
      objects: {
        isConfigured() {
          const context = getCloudflareContextMock();
          bucket = context?.env?.R2_BUCKET;
          return Boolean(bucket);
        },
        delete: (key) => bucket.delete(key), put: async () => {},
      },
    });
  } };
});

vi.mock("@orpc/server", async () => {
  const actual = await vi.importActual<typeof import("@orpc/server")>("@orpc/server");
  const { actionClient } = await import("@xsaas/saas-vinext/actions/safe-action.ts");
  const { mockContractImplementation } = await import("@xsaas/app/tests/fixtures/contract-action-implementation.ts");
  return {
    ...actual,
    implement: (contract: Parameters<typeof mockContractImplementation>[0]["contract"]) => mockContractImplementation({
      contract,
      actionClient: actionClient as unknown as Parameters<typeof mockContractImplementation>[0]["actionClient"],
      createContext: async () => {
        const { assertCmsEnabled } = await import("@xsaas/saas-server/modules/cms/configuration/index.ts");
        assertCmsEnabled();
        const { requireAdmin } = await import("@xsaas/saas-server/composition/identity/current-session.ts");
        await requireAdmin();
        const { createApplicationCmsMediaService } = await import("@xsaas/saas-server/composition/cms/media/library.ts");
        return { cms: { media: createApplicationCmsMediaService() } };
      },
    }),
  };
});

const { cmsMediaRouter } = await import("@xsaas/saas-server/runtime/http/browser/operations/cms/media.ts");
const { deleteCmsMedia: deleteCmsMediaAction, updateCmsMedia: updateCmsMediaAction } = fixtureRouterClient(cmsMediaRouter);
const { reportCmsCachePurge } = await import("@xsaas/saas-server/modules/cms/cache/cms-cache-purge-report.ts");
const { CMS_CACHE_PURGE_OK, CMS_PURGE_STATUS, WORKERS_CACHE_PURGE_OUTCOME } = await import(
  "@xsaas/saas-server/runtime/policy/cache/cache-purge.ts"
);

const ZONE_PURGE_FAILED = { ...CMS_CACHE_PURGE_OK, zone: CMS_PURGE_STATUS.FAILED };

const DELETED_BUCKET_KEY = "cms-images/docs/deleted.png";

function selectWhereResult(result: unknown[]) {
  return {
    from: vi.fn(() => ({
      where: vi.fn().mockResolvedValue(result),
    })),
  };
}

function selectJoinWhereResult(result: unknown[]) {
  return {
    from: vi.fn(() => ({
      innerJoin: vi.fn(() => ({
        where: vi.fn().mockResolvedValue(result),
      })),
    })),
  };
}

function mockMediaUpdateDb() {
  const content = {
    type: "doc",
    content: [
      {
        type: "image",
        attrs: {
          src: "/api/cms-images/cms-images/docs/hero.png",
          alt: "Old alt",
        },
      },
    ],
  };
  const mediaSetMock = vi.fn(() => ({
    where: vi.fn(() => ({
      returning: vi.fn().mockResolvedValue([{ id: "media_hero" }]),
    })),
  }));
  const updateWhereMock = vi.fn().mockResolvedValue(undefined);
  const db = {
    select: vi
      .fn()
      .mockReturnValueOnce(selectWhereResult([
        {
          id: "media_hero",
          bucketKey: "cms-images/docs/hero.png",
        },
      ]))
      .mockReturnValueOnce(selectJoinWhereResult([
        {
          id: "entry_docs_intro",
          collection: "docs",
          slug: "intro",
          title: "Intro",
          seoDescription: "Intro SEO",
          content,
        },
      ])),
    update: vi
      .fn()
      .mockReturnValueOnce({ set: mediaSetMock })
      .mockReturnValueOnce({
        set: vi.fn(() => ({
          where: updateWhereMock,
        })),
      }),
  };
  getDBMock.mockReturnValue(db);
  requireAdminMock.mockResolvedValue({ userId: "usr_admin" });

  return { mediaSetMock, updateWhereMock };
}

function mockMediaDeleteDb({ usageCount = 0 }: { usageCount?: number } = {}) {
  const r2DeleteMock = vi.fn(async () => undefined);
  const rowDeleteWhereMock = vi.fn(async () => undefined);
  getDBMock.mockReturnValue({
    select: vi
      .fn()
      .mockReturnValueOnce(selectWhereResult([{ id: "media_deleted", bucketKey: DELETED_BUCKET_KEY }]))
      .mockReturnValueOnce(selectWhereResult([{ count: usageCount }])),
    delete: vi.fn(() => ({ where: rowDeleteWhereMock })),
  });
  getCloudflareContextMock.mockReturnValue({ env: { R2_BUCKET: { delete: r2DeleteMock } } });
  requireAdminMock.mockResolvedValue({ userId: "usr_admin" });

  return { r2DeleteMock, rowDeleteWhereMock };
}

describe("CMS media actions", () => {
  afterEach(() => {
    vi.clearAllMocks();
  });

  test("updateCmsMediaAction resyncs CMS search when embedded image alt text changes", async () => {
    const { updateWhereMock } = mockMediaUpdateDb();

    await updateCmsMediaAction({
      mediaId: "media_hero",
      alt: "New searchable alt",
    });

    expect(updateWhereMock).toHaveBeenCalled();
    expect(syncCmsEntrySearchMock).toHaveBeenCalledWith({
      entryId: "entry_docs_intro",
      collection: "docs",
      slug: "intro",
      title: "Intro",
      seoDescription: "Intro SEO",
      content: {
        type: "doc",
        content: [
          {
            type: "image",
            attrs: {
              src: "/api/cms-images/cms-images/docs/hero.png",
              alt: "New searchable alt",
              title: "New searchable alt",
            },
          },
        ],
      },
    });
    // One call per action, not per affected entry, so the action sends one Workers Caching purge.
    expect(invalidateCmsEntriesMock).toHaveBeenCalledTimes(1);
    expect(invalidateCmsEntriesMock).toHaveBeenCalledWith({
      entries: [{ collection: "docs", slug: "intro" }],
    });
  });

  // The alt text is saved either way; the media page shows a warning toast from this field.
  test("updateCmsMediaAction reports a failed zone purge from the entry invalidation", async () => {
    mockMediaUpdateDb();
    invalidateCmsEntriesMock.mockImplementationOnce(async () => {
      reportCmsCachePurge(ZONE_PURGE_FAILED);
    });

    const result = await updateCmsMediaAction({ mediaId: "media_hero", alt: "New alt" });

    expect(result).toEqual(expect.objectContaining({ success: true, cachePurge: ZONE_PURGE_FAILED }));
  });

  // Workers Caching kept a deleted image until the next deploy, because no purge named it.
  test("deleteCmsMediaAction purges the edge copy of the image after both deletes", async () => {
    const { r2DeleteMock, rowDeleteWhereMock } = mockMediaDeleteDb();

    await deleteCmsMediaAction({ mediaId: "media_deleted" });

    expect(purgeWorkersCacheAfterWriteMock).toHaveBeenCalledWith({
      tags: [CACHE_TAGS.cmsMedia(DELETED_BUCKET_KEY)],
    });
    const purgeOrder = purgeWorkersCacheAfterWriteMock.mock.invocationCallOrder[0];
    expect(r2DeleteMock.mock.invocationCallOrder[0]).toBeLessThan(purgeOrder);
    expect(rowDeleteWhereMock.mock.invocationCallOrder[0]).toBeLessThan(purgeOrder);
  });

  // The image stays at the edge until its TTL ends, so the admin must not read plain success.
  // The field is the same one every CMS write reports.
  test("deleteCmsMediaAction still succeeds when the edge purge fails, and says so", async () => {
    const { r2DeleteMock } = mockMediaDeleteDb();
    purgeWorkersCacheAfterWriteMock.mockResolvedValueOnce(WORKERS_CACHE_PURGE_OUTCOME.FAILED);

    const result = await deleteCmsMediaAction({ mediaId: "media_deleted" });

    expect(r2DeleteMock).toHaveBeenCalledWith(DELETED_BUCKET_KEY);
    expect(result).toEqual({
      success: true,
      cachePurge: { ...CMS_CACHE_PURGE_OK, workersCache: CMS_PURGE_STATUS.FAILED },
    });
  });

  test("deleteCmsMediaAction reports no purge failure when the edge purge went through", async () => {
    mockMediaDeleteDb();
    purgeWorkersCacheAfterWriteMock.mockResolvedValueOnce(WORKERS_CACHE_PURGE_OUTCOME.OK);

    const result = await deleteCmsMediaAction({ mediaId: "media_deleted" });

    expect(result).toEqual({ success: true, cachePurge: CMS_CACHE_PURGE_OK });
  });

  // A row that names a deleted file is a broken image; a file with no row is an orphan the sweep removes.
  test("deleteCmsMediaAction deletes the row before the R2 object", async () => {
    const { r2DeleteMock, rowDeleteWhereMock } = mockMediaDeleteDb();

    await deleteCmsMediaAction({ mediaId: "media_deleted" });

    expect(rowDeleteWhereMock.mock.invocationCallOrder[0])
      .toBeLessThan(r2DeleteMock.mock.invocationCallOrder[0]);
  });

  test("deleteCmsMediaAction keeps the R2 object when the row delete fails", async () => {
    const { r2DeleteMock, rowDeleteWhereMock } = mockMediaDeleteDb();
    const error = new Error("D1 unavailable");
    rowDeleteWhereMock.mockRejectedValueOnce(error);

    await expect(deleteCmsMediaAction({ mediaId: "media_deleted" })).rejects.toBe(error);

    expect(r2DeleteMock).not.toHaveBeenCalled();
    expect(purgeWorkersCacheAfterWriteMock).not.toHaveBeenCalled();
  });

  test.each([1, 3])("deleteCmsMediaAction preserves a usage count of %i in its localized refusal", async (usageCount) => {
    const { r2DeleteMock, rowDeleteWhereMock } = mockMediaDeleteDb({ usageCount });

    await expect(deleteCmsMediaAction({ mediaId: "media_deleted" })).rejects.toMatchObject({
      code: "CONFLICT",
      messageKey: "Client.Admin.Feedback.mediaInUse",
      messageParams: { count: usageCount },
    });

    expect(rowDeleteWhereMock).not.toHaveBeenCalled();
    expect(r2DeleteMock).not.toHaveBeenCalled();
    expect(purgeWorkersCacheAfterWriteMock).not.toHaveBeenCalled();
  });

  test("deleteCmsMediaAction localizes missing storage before attempting any delete", async () => {
    const { r2DeleteMock, rowDeleteWhereMock } = mockMediaDeleteDb();
    getCloudflareContextMock.mockReturnValueOnce({ env: {} });

    await expect(deleteCmsMediaAction({ mediaId: "media_deleted" })).rejects.toMatchObject({
      code: "INTERNAL_SERVER_ERROR",
      messageKey: "Client.Admin.Feedback.mediaStorageNotConfigured",
    });

    expect(rowDeleteWhereMock).not.toHaveBeenCalled();
    expect(r2DeleteMock).not.toHaveBeenCalled();
  });

  test("updateCmsMediaAction localizes a missing record before writing", async () => {
    const update = vi.fn();
    getDBMock.mockReturnValue({ select: vi.fn(() => selectWhereResult([])), update });
    requireAdminMock.mockResolvedValue({ userId: "usr_admin" });

    await expect(updateCmsMediaAction({ mediaId: "media_missing", alt: "New alt" })).rejects.toMatchObject({
      code: "NOT_FOUND",
      messageKey: "Client.Admin.Cms.mediaNotFound",
    });

    expect(update).not.toHaveBeenCalled();
    expect(invalidateCmsEntriesMock).not.toHaveBeenCalled();
  });

  test("updateCmsMediaAction clears the alt text and the image node attrs on an empty save", async () => {
    const { mediaSetMock } = mockMediaUpdateDb();

    await updateCmsMediaAction({ mediaId: "media_hero", alt: "" });

    expect(mediaSetMock).toHaveBeenCalledWith({ alt: null });
    expect(syncCmsEntrySearchMock).toHaveBeenCalledWith(expect.objectContaining({
      content: {
        type: "doc",
        content: [
          {
            type: "image",
            attrs: { src: "/api/cms-images/cms-images/docs/hero.png", alt: null, title: null },
          },
        ],
      },
    }));
  });
});

describe("CMS deployment capability", () => {
  afterEach(() => {
    capability.enabled = true;
    vi.clearAllMocks();
  });

  test.each(registeredActions)("rejects a legacy action while disabled (%#)", async (handler) => {
    capability.enabled = false;

    await expect(handler({ parsedInput: {} })).rejects.toMatchObject({
      code: "PRECONDITION_FAILED",
      messageKey: "Client.Errors.cmsDisabled",
    });
    expect(requireAdminMock).not.toHaveBeenCalled();
  });
});
