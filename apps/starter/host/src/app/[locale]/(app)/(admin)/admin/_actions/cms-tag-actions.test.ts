import { fixtureRouterClient } from "@xsaas/app/tests/fixtures/contract-action-implementation.ts";
import { afterEach, describe, expect, test, vi } from "vitest";

import { DEFAULT_LOCALE } from "@xsaas/app/config/i18n/config.ts";

const {
  createCmsTagMock,
  createCmsTagTranslationMock,
  deleteCmsTagMock,
  getCmsTagsMock,
  getFreshCmsTagsMock,
  requireAdminMock,
  updateCmsTagMock,
} = vi.hoisted(() => ({
  createCmsTagMock: vi.fn(),
  createCmsTagTranslationMock: vi.fn(),
  deleteCmsTagMock: vi.fn(),
  getCmsTagsMock: vi.fn(),
  getFreshCmsTagsMock: vi.fn(),
  requireAdminMock: vi.fn(),
  updateCmsTagMock: vi.fn(),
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

vi.mock("@xsaas/saas-vinext/actions/application-cms.ts", () => ({ createFrameworkCmsService: () => ({ tags: {
  createCmsTag: createCmsTagMock,
  createCmsTagTranslation: createCmsTagTranslationMock,
  deleteCmsTag: deleteCmsTagMock,
  getCmsTags: getCmsTagsMock,
  getFreshCmsTags: getFreshCmsTagsMock,
  updateCmsTag: updateCmsTagMock,
} }) }));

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

const { cmsTagsRouter } = await import("@xsaas/saas-server/runtime/http/browser/operations/cms/tags.ts");
const { createCmsTag: createCmsTagAction, createTagTranslation: createTagTranslationAction, deleteCmsTag: deleteCmsTagAction, listCmsTags: listCmsTagsAction, updateCmsTag: updateCmsTagAction } = fixtureRouterClient(cmsTagsRouter);
const { reportCmsCachePurge } = await import("@xsaas/saas-server/modules/cms/cache/cms-cache-purge-report.ts");
const { CMS_CACHE_PURGE_OK, CMS_PURGE_STATUS } = await import("@xsaas/saas-server/runtime/policy/cache/cache-purge.ts");

const ZONE_PURGE_FAILED = { ...CMS_CACHE_PURGE_OK, zone: CMS_PURGE_STATUS.FAILED };

const TAG = { id: "tag_release_notes", slug: "release-notes", name: "Release notes" };

// Each tag write runs the zone purge inside its library mutation, so the mock reports from there.
const TAG_WRITES = [
  {
    name: "createCmsTagAction",
    mutationMock: createCmsTagMock,
    run: () => createCmsTagAction({ name: TAG.name, slug: TAG.slug }),
  },
  {
    name: "updateCmsTagAction",
    mutationMock: updateCmsTagMock,
    run: () => updateCmsTagAction({ id: TAG.id, name: TAG.name }),
  },
  {
    name: "deleteCmsTagAction",
    mutationMock: deleteCmsTagMock,
    run: () => deleteCmsTagAction({ id: TAG.id }),
  },
  {
    name: "createTagTranslationAction",
    mutationMock: createCmsTagTranslationMock,
    run: () => createTagTranslationAction({
      slug: TAG.slug,
      sourceLocale: DEFAULT_LOCALE,
      targetLocale: DEFAULT_LOCALE,
      autoTranslate: false,
    }),
  },
];

describe("CMS tag actions", () => {
  afterEach(() => {
    vi.clearAllMocks();
  });

  test("listCmsTagsAction reads tags from D1, not the data cache", async () => {
    requireAdminMock.mockResolvedValue({ userId: "usr_admin" });
    getFreshCmsTagsMock.mockResolvedValue([TAG]);

    await expect(listCmsTagsAction()).resolves.toEqual([TAG]);

    expect(getCmsTagsMock).not.toHaveBeenCalled();
  });

  test("deleteCmsTagAction returns success after the native tag deletion", async () => {
    requireAdminMock.mockResolvedValue({ userId: "usr_admin" });
    deleteCmsTagMock.mockResolvedValue(undefined);

    await expect(deleteCmsTagAction({ id: "tag_release_notes" })).resolves.toEqual({
      success: true, cachePurge: CMS_CACHE_PURGE_OK,
    });

    expect(deleteCmsTagMock).toHaveBeenCalledWith("tag_release_notes");
  });

  // The write is saved either way; the tag pages show a warning toast from this field.
  test.each(TAG_WRITES)("$name reports a failed zone purge from inside the write", async ({
    mutationMock,
    run,
  }) => {
    requireAdminMock.mockResolvedValue({ userId: "usr_admin" });
    mutationMock.mockImplementation(async () => {
      reportCmsCachePurge(ZONE_PURGE_FAILED);
      return TAG;
    });

    expect(await run()).toEqual(expect.objectContaining({ cachePurge: ZONE_PURGE_FAILED }));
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
