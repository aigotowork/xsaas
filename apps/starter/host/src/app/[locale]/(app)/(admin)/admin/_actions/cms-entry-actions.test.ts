import { fixtureRouterClient } from "@xsaas/app/tests/fixtures/contract-action-implementation.ts";
import { afterEach, describe, expect, test, vi } from "vitest";

import { DEFAULT_LOCALE } from "@xsaas/app/config/i18n/config.ts";

const {
  createCmsEntryMock,
  createCmsEntryTranslationMock,
  deleteCmsEntryMock,
  generateSeoDescriptionMock,
  getCmsCollectionCountMock,
  getCmsCollectionMock,
  getCmsEntryByIdMock,
  getEntryLocalesForSlugsMock,
  markCmsEntryTranslationReviewedMock,
  requireAdminMock,
  retranslateCmsEntryMock,
  updateCmsEntryMock,
} = vi.hoisted(() => ({
  createCmsEntryMock: vi.fn(),
  createCmsEntryTranslationMock: vi.fn(),
  deleteCmsEntryMock: vi.fn(),
  generateSeoDescriptionMock: vi.fn(),
  getCmsCollectionCountMock: vi.fn(),
  getCmsCollectionMock: vi.fn(),
  getCmsEntryByIdMock: vi.fn(),
  getEntryLocalesForSlugsMock: vi.fn(),
  markCmsEntryTranslationReviewedMock: vi.fn(),
  requireAdminMock: vi.fn(),
  retranslateCmsEntryMock: vi.fn(),
  updateCmsEntryMock: vi.fn(),
}));

const capability = vi.hoisted(() => ({ enabled: true }));
const registeredActions: Array<(args: { parsedInput: unknown }) => unknown> = [];

vi.mock("@xsaas/app/config/cms.ts", () => ({
  get CMS_ENABLED() {
    return capability.enabled;
  },
}));

vi.mock("server-only", () => ({}));

// Domain cache invalidation is covered by the native CMS invalidator suites.
vi.mock("@xsaas/saas-server/modules/content/representations/purge-page-cache.ts", () => ({
  purgeMarkdownPageCache: vi.fn(),
}));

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

vi.mock("@xsaas/saas-vinext/actions/application-cms.ts", () => ({ createFrameworkCmsService: () => ({
  entries: {
    createCmsEntry: createCmsEntryMock, createCmsEntryTranslation: createCmsEntryTranslationMock,
    deleteCmsEntry: deleteCmsEntryMock, getFreshCmsCollection: getCmsCollectionMock, getFreshCmsCollectionCount: getCmsCollectionCountMock,
    getCmsEntryById: getCmsEntryByIdMock, getEntryLocalesForSlugs: getEntryLocalesForSlugsMock,
    markCmsEntryTranslationReviewed: markCmsEntryTranslationReviewedMock, retranslateCmsEntry: retranslateCmsEntryMock, updateCmsEntry: updateCmsEntryMock,
  }, translation: { generateSeoDescription: generateSeoDescriptionMock },
}) }));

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

const { cmsEntriesRouter } = await import("@xsaas/saas-server/runtime/http/browser/operations/cms/entries.ts");
const { createTranslation: createTranslationAction, deleteCmsEntry: deleteCmsEntryAction, retranslateTranslation: retranslateTranslationAction, updateCmsEntry: updateCmsEntryAction } = fixtureRouterClient(cmsEntriesRouter);
const { reportCmsCachePurge } = await import("@xsaas/saas-server/modules/cms/cache/cms-cache-purge-report.ts");
const { CMS_CACHE_PURGE_OK, CMS_PURGE_STATUS } = await import("@xsaas/saas-server/runtime/policy/cache/cache-purge.ts");

const ZONE_PURGE_FAILED = { ...CMS_CACHE_PURGE_OK, zone: CMS_PURGE_STATUS.FAILED };

const UPDATED_ENTRY = { id: "entry_launch_notes", collection: "blog", slug: "launch-notes" };

describe("CMS entry actions", () => {
  afterEach(() => {
    vi.clearAllMocks();
  });

  test("deleteCmsEntryAction returns the committed native deletion result", async () => {
    requireAdminMock.mockResolvedValue({ userId: "usr_admin" });
    deleteCmsEntryMock.mockResolvedValue(undefined);

    await expect(deleteCmsEntryAction({ id: "entry_launch_notes" })).resolves.toEqual({
      success: true, cachePurge: CMS_CACHE_PURGE_OK,
    });

    expect(deleteCmsEntryMock).toHaveBeenCalledWith({ id: "entry_launch_notes" });
  });

  // The write is saved either way; the editor shows a warning toast from this field.
  test("updateCmsEntryAction reports a failed zone purge from inside the write", async () => {
    requireAdminMock.mockResolvedValue({ userId: "usr_admin" });
    getCmsEntryByIdMock.mockResolvedValue(UPDATED_ENTRY);
    updateCmsEntryMock.mockImplementation(async () => {
      reportCmsCachePurge(ZONE_PURGE_FAILED);
      return UPDATED_ENTRY;
    });

    const result = await updateCmsEntryAction({ id: UPDATED_ENTRY.id, title: "Launch notes" });

    expect(result).toEqual({ ...UPDATED_ENTRY, cachePurge: ZONE_PURGE_FAILED });
  });

  test("createTranslationAction reports a failed zone purge from inside the write", async () => {
    requireAdminMock.mockResolvedValue({ userId: "usr_admin" });
    createCmsEntryTranslationMock.mockImplementation(async () => {
      reportCmsCachePurge(ZONE_PURGE_FAILED);
      return { ...UPDATED_ENTRY, aiTranslated: false };
    });

    const result = await createTranslationAction({
      collection: "blog",
      slug: UPDATED_ENTRY.slug,
      sourceLocale: DEFAULT_LOCALE,
      targetLocale: DEFAULT_LOCALE,
      autoTranslate: false,
    });

    expect(result).toEqual({ ...UPDATED_ENTRY, aiTranslated: false, cachePurge: ZONE_PURGE_FAILED });
  });

  // The banner reloads the page after this action, so the field rides the reload stash.
  test("retranslateTranslationAction reports a failed zone purge from inside the write", async () => {
    requireAdminMock.mockResolvedValue({ userId: "usr_admin" });
    retranslateCmsEntryMock.mockImplementation(async () => {
      reportCmsCachePurge(ZONE_PURGE_FAILED);
      return UPDATED_ENTRY;
    });

    const result = await retranslateTranslationAction({ id: UPDATED_ENTRY.id });

    expect(result).toEqual({ ...UPDATED_ENTRY, cachePurge: ZONE_PURGE_FAILED });
  });

  // No drift only re-anchors the hashes: no page changes, so no zone purge runs.
  test("retranslateTranslationAction reports no failure when no zone purge ran", async () => {
    requireAdminMock.mockResolvedValue({ userId: "usr_admin" });
    retranslateCmsEntryMock.mockResolvedValue(UPDATED_ENTRY);

    const result = await retranslateTranslationAction({ id: UPDATED_ENTRY.id });

    expect(result).toEqual({ ...UPDATED_ENTRY, cachePurge: CMS_CACHE_PURGE_OK });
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
