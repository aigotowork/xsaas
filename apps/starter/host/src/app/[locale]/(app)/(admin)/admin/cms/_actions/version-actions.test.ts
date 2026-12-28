import { fixtureRouterClient } from "@xsaas/app/tests/fixtures/contract-action-implementation.ts";
/** @aiPurpose Verify authorized version actions with an isolated native entry capability and real cache reporting. */
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

import { collectionSlugs } from "@xsaas/app/config/cms-collections.ts";
import { CMS_ENTRY_STATUS } from "@xsaas/saas-server/modules/cms/model/index.ts";
import type { CmsService } from "@xsaas/saas-server/modules/cms/contracts.ts";
import type { CmsEntryService } from "@xsaas/saas-server/modules/cms/entry/contracts.ts";
import type { GetCmsCollectionResult } from "@xsaas/saas-server/modules/cms/model/index.ts";
import { DEFAULT_LOCALE } from "@xsaas/app/config/i18n/config.ts";

const {
  createFrameworkCmsServiceMock,
  requireAdminMock,
} = vi.hoisted(() => ({
  createFrameworkCmsServiceMock: vi.fn<() => Pick<CmsService, "entries">>(),
  requireAdminMock: vi.fn(),
}));

const capability = vi.hoisted(() => ({ enabled: true }));
const registeredActions: Array<(args: { parsedInput: unknown }) => unknown> = [];

vi.mock("@xsaas/app/config/cms.ts", () => ({
  get CMS_ENABLED() {
    return capability.enabled;
  },
}));

vi.mock("server-only", () => ({}));

vi.mock("@xsaas/saas-server/composition/identity/current-session.ts", () => ({
  requireAdmin: requireAdminMock,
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

vi.mock("@xsaas/saas-vinext/actions/application-cms.ts", () => ({
  createFrameworkCmsService: createFrameworkCmsServiceMock,
}));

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
        const session = await requireAdmin();
        const { createFrameworkCmsService } = await import("@xsaas/saas-vinext/actions/application-cms.ts");
        return { cms: createFrameworkCmsService(), actorId: session.userId };
      },
    }),
  };
});

const { cmsVersionsRouter } = await import("@xsaas/saas-server/runtime/http/browser/operations/cms/versions.ts");
const { revertCmsEntryVersion: revertCmsEntryVersionAction } = fixtureRouterClient(cmsVersionsRouter);
const { reportCmsCachePurge } = await import("@xsaas/saas-server/modules/cms/cache/cms-cache-purge-report.ts");
const { CMS_CACHE_PURGE_OK, CMS_PURGE_STATUS } = await import("@xsaas/saas-server/runtime/policy/cache/cache-purge.ts");

const ZONE_PURGE_FAILED = { ...CMS_CACHE_PURGE_OK, zone: CMS_PURGE_STATUS.FAILED };

const COLLECTION = collectionSlugs[0];
const NOW = new Date("2026-01-10T00:00:00.000Z");
const REVERTED_ENTRY: GetCmsCollectionResult = {
  id: "entry_launch_notes", collection: COLLECTION, slug: "launch-notes", title: "Launch notes",
  content: {}, fields: {}, seoDescription: null, status: CMS_ENTRY_STATUS.PUBLISHED,
  publishedAt: null, featuredImageId: null, sourceContentHashes: null, locale: DEFAULT_LOCALE,
  createdBy: "usr_admin", createdAt: NOW, updatedAt: NOW, updateCounter: 0,
};

function entryCapability() {
  return {
    getCmsCollection: vi.fn<CmsEntryService["getCmsCollection"]>(),
    getFreshCmsCollection: vi.fn<CmsEntryService["getFreshCmsCollection"]>(),
    getCmsCollectionCount: vi.fn<CmsEntryService["getCmsCollectionCount"]>(),
    getFreshCmsCollectionCount: vi.fn<CmsEntryService["getFreshCmsCollectionCount"]>(),
    getCmsEntryById: vi.fn<CmsEntryService["getCmsEntryById"]>(),
    getCmsEntryBySlug: vi.fn<CmsEntryService["getCmsEntryBySlug"]>(),
    getEntryLocales: vi.fn<CmsEntryService["getEntryLocales"]>(),
    getEntryLocaleSiblings: vi.fn<CmsEntryService["getEntryLocaleSiblings"]>(),
    getEntryLocalesForSlugs: vi.fn<CmsEntryService["getEntryLocalesForSlugs"]>(),
    createCmsEntry: vi.fn<CmsEntryService["createCmsEntry"]>(),
    updateCmsEntry: vi.fn<CmsEntryService["updateCmsEntry"]>(),
    deleteCmsEntry: vi.fn<CmsEntryService["deleteCmsEntry"]>(),
    createCmsEntryTranslation: vi.fn<CmsEntryService["createCmsEntryTranslation"]>(),
    retranslateCmsEntry: vi.fn<CmsEntryService["retranslateCmsEntry"]>(),
    markCmsEntryTranslationReviewed: vi.fn<CmsEntryService["markCmsEntryTranslationReviewed"]>(),
    getCmsEntryVersions: vi.fn<CmsEntryService["getCmsEntryVersions"]>(),
    getCmsEntryVersionCount: vi.fn<CmsEntryService["getCmsEntryVersionCount"]>(),
    deleteCmsEntryVersion: vi.fn<CmsEntryService["deleteCmsEntryVersion"]>(),
    revertCmsEntryToVersion: vi.fn<CmsEntryService["revertCmsEntryToVersion"]>(),
  } satisfies CmsEntryService;
}

describe("CMS entry version actions", () => {
  let entries: ReturnType<typeof entryCapability>;

  beforeEach(() => {
    entries = entryCapability();
    createFrameworkCmsServiceMock.mockReturnValue({ entries });
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  test.each(collectionSlugs)("reverts through the native version capability without an extra entry read (%s)", async (collection) => {
    requireAdminMock.mockResolvedValue({ userId: "usr_admin" });
    const restored = { ...REVERTED_ENTRY, collection, slug: "restored-launch-notes", scheduleCleared: false };
    entries.revertCmsEntryToVersion.mockResolvedValue(restored);

    await expect(revertCmsEntryVersionAction({
      entryId: REVERTED_ENTRY.id,
      versionId: "version_1",
    })).resolves.toEqual({ ...restored, cachePurge: CMS_CACHE_PURGE_OK });

    expect(createFrameworkCmsServiceMock).toHaveBeenCalledOnce();
    expect(entries.getCmsEntryById).not.toHaveBeenCalled();
    expect(entries.revertCmsEntryToVersion).toHaveBeenCalledWith({
      entryId: REVERTED_ENTRY.id,
      versionId: "version_1",
    });
  });

  // The editor reloads after a revert, so the field rides the reload stash to the next page.
  test("revertCmsEntryVersionAction reports a failed zone purge from inside the write", async () => {
    requireAdminMock.mockResolvedValue({ userId: "usr_admin" });
    entries.revertCmsEntryToVersion.mockImplementation(async () => {
      reportCmsCachePurge(ZONE_PURGE_FAILED);
      return { ...REVERTED_ENTRY, scheduleCleared: false };
    });

    const result = await revertCmsEntryVersionAction({
      entryId: REVERTED_ENTRY.id,
      versionId: "version_1",
    });

    expect(result).toEqual({ ...REVERTED_ENTRY, scheduleCleared: false, cachePurge: ZONE_PURGE_FAILED });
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
    expect(createFrameworkCmsServiceMock).not.toHaveBeenCalled();
  });
});
