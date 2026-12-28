import { fixtureRouterClient } from "@xsaas/app/tests/fixtures/contract-action-implementation.ts";
import { afterEach, describe, expect, test, vi } from "vitest";

import { cmsNavigationKeys } from "@xsaas/app/config/cms-collections.ts";

const { requireAdminMock, saveCmsNavigationTreeMock } = vi.hoisted(() => ({
  requireAdminMock: vi.fn(),
  saveCmsNavigationTreeMock: vi.fn(),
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

vi.mock("@xsaas/saas-vinext/actions/application-cms.ts", () => ({ createFrameworkCmsService: () => ({ navigation: { saveCmsNavigationTree: saveCmsNavigationTreeMock }, icons: { searchIcons: vi.fn() }, translation: { translateText: vi.fn() } }) }));

vi.mock("@xsaas/saas-server/modules/cms/icons/cms-icon-rules.ts", () => ({
  buildCustomIconKey: vi.fn(),
  parseUploadedSvgIcon: vi.fn(),
}));

vi.mock("@xsaas/saas-cloudflare/runtime/with-rate-limit.ts", () => ({
  RATE_LIMITS: { CMS_ICON_PICKER: { limit: 1, window: "1 minute" } },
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

const { cmsNavigationRouter } = await import("@xsaas/saas-server/runtime/http/browser/operations/cms/navigation.ts");
const { saveCmsNavigationTree: saveCmsNavigationTreeAction } = fixtureRouterClient(cmsNavigationRouter);
const { reportCmsCachePurge } = await import("@xsaas/saas-server/modules/cms/cache/cms-cache-purge-report.ts");
const { CMS_CACHE_PURGE_OK, CMS_PURGE_STATUS } = await import("@xsaas/saas-server/runtime/policy/cache/cache-purge.ts");

const ZONE_PURGE_FAILED = { ...CMS_CACHE_PURGE_OK, zone: CMS_PURGE_STATUS.FAILED };

const SAVED_TREE = { nodes: [], iconBodyByKey: {} };

describe("CMS navigation actions", () => {
  afterEach(() => {
    vi.clearAllMocks();
  });

  // The tree is saved either way; the navigation manager shows a warning toast from this field.
  test("saveCmsNavigationTreeAction reports a failed zone purge from inside the save", async () => {
    requireAdminMock.mockResolvedValue({ userId: "usr_admin" });
    saveCmsNavigationTreeMock.mockImplementation(async () => {
      reportCmsCachePurge(ZONE_PURGE_FAILED);
      return SAVED_TREE;
    });

    const result = await saveCmsNavigationTreeAction({
      navigationKey: cmsNavigationKeys[0],
      items: [],
    });

    expect(result).toEqual({ ...SAVED_TREE, cachePurge: ZONE_PURGE_FAILED });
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
