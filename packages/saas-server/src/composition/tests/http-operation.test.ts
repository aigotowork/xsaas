import { beforeEach, expect, test, vi } from "vitest";
import { createApplicationHttpOperationDependencies } from "../http-operation";

const adapters = vi.hoisted(() => ({
  cookieSession: vi.fn(), analytics: vi.fn(), adminIdentity: vi.fn(), cms: vi.fn(), audience: vi.fn(),
}));
vi.mock("server-only", () => ({}));
vi.mock("@xsaas/saas-server/composition/identity/current-session.ts", () => ({ readCookieSessionFromHeaders: adapters.cookieSession }));
vi.mock("../analytics/index", () => ({ createApplicationAnalytics: adapters.analytics }));
vi.mock("../identity/admin-identity", () => ({ createApplicationAdminIdentity: adapters.adminIdentity }));
vi.mock("@xsaas/saas-server/modules/cms/cms-capability.ts", () => ({ assertCmsEnabled: adapters.cms }));
vi.mock("@xsaas/saas-server/runtime/operation/audience-guards.ts", () => ({ assertOperationAudience: adapters.audience }));

beforeEach(() => {
  vi.resetAllMocks();
});

test("native HTTP dependency construction acquires no invocation capability", () => {
  createApplicationHttpOperationDependencies();
  for (const adapter of Object.values(adapters)) {
    expect(adapter).not.toHaveBeenCalled();
  }
});

test("selected HTTP guards recheck native CMS and audience policy on every invocation", async () => {
  const dependencies = createApplicationHttpOperationDependencies();
  await dependencies.assertCapability?.("cms");
  dependencies.assertAudience?.({ audience: "team", teamId: "workspace" });
  expect(adapters.cms).toHaveBeenCalledOnce();
  expect(adapters.audience).toHaveBeenCalledExactlyOnceWith({ audience: "team", teamId: "workspace" });

  const capabilityDenied = new Error("CMS disabled");
  const audienceDenied = new Error("Audience denied");
  adapters.cms.mockImplementation(() => { throw capabilityDenied; });
  adapters.audience.mockImplementation(() => { throw audienceDenied; });
  expect(() => dependencies.assertCapability?.("cms")).toThrow(capabilityDenied);
  expect(() => dependencies.assertAudience?.({ audience: "account" })).toThrow(audienceDenied);
  expect(adapters.cms).toHaveBeenCalledTimes(2);
  expect(adapters.audience).toHaveBeenCalledTimes(2);
  expect(adapters.cookieSession).not.toHaveBeenCalled();
  expect(adapters.analytics).not.toHaveBeenCalled();
  expect(adapters.adminIdentity).not.toHaveBeenCalled();
});
