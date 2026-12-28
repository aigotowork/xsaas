/** @aiPurpose Prove selected Billing registrations reach real customer/staff access and preserve invocation resources. */
import { beforeEach, expect, test, vi } from "vitest";
import type { ApplicationBilling, InstalledApplicationBilling } from "./contracts";
import { createBillingInvocation, requireApplicationBilling } from "./application";
import { createApplicationBillingScope, createApplicationBillingRuntime, createApplicationBillingMaintenance } from "./index";
import { createBillingAccess } from "./access";
import { assertBillingResourceTarget } from "@xsaas/saas-server/modules/billing/access/authorize.ts";
import { createTestBillingRuntime } from "@xsaas/app/tests/fixtures/billing-runtime.ts";

const boundary = vi.hoisted(() => ({
  selection: { installed: false } as ApplicationBilling,
  getDB: vi.fn(() => ({ invocationId: crypto.randomUUID() })),
  createDatabaseClient: vi.fn(({ session }: { session: D1DatabaseSession }) => ({ session })),
  authorize: vi.fn(async () => ({ userId: "member" })),
  recover: vi.fn(), grants: vi.fn(),
}));
vi.mock("server-only", () => ({}));
vi.mock("@xsaas/app/server/billing.ts", () => ({ get applicationBilling() { return boundary.selection; } }));
vi.mock("@xsaas/saas-cloudflare/database/index.ts", () => ({ getDB: boundary.getDB, createDatabaseClient: boundary.createDatabaseClient }));
vi.mock("@xsaas/saas-server/composition/teams/authority.ts", () => ({ requireTeamPermission: boundary.authorize }));
vi.mock("@xsaas/saas-server/composition/identity/current-session.ts", () => ({ requireVerifiedEmail: boundary.authorize }));
vi.mock("@xsaas/saas-server/composition/teams/membership.ts", () => ({ getActiveTeamMembership: vi.fn() }));
vi.mock("@xsaas/saas-server/composition/billing/subscriptions.ts", () => ({ getTeamSubscription: vi.fn() }));
vi.mock("@xsaas/saas-server/runtime/operation/principal.ts", () => ({ getBearerPrincipal: () => null, requireScope: vi.fn() }));
vi.mock("@xsaas/saas-server/runtime/operation/audience-guards.ts", () => ({ assertTeamAudience: vi.fn() }));
vi.mock("@xsaas/saas-server/modules/billing/commerce/index.ts", async (importOriginal) => ({
  ...await importOriginal<typeof import("@xsaas/saas-server/modules/billing/commerce/index.ts")>(), recoverPaidPurchases: boundary.recover,
}));
vi.mock("@xsaas/saas-server/modules/billing/fulfillment/index.ts", async (importOriginal) => ({
  ...await importOriginal<typeof import("@xsaas/saas-server/modules/billing/fulfillment/index.ts")>(), ensureDueGrants: boundary.grants,
}));

beforeEach(() => {
  vi.clearAllMocks();
  boundary.selection = { installed: false };
});

test("an uninstalled application refuses before acquiring resources or constructing any runtime", () => {
  expect(requireApplicationBilling).toThrow(expect.objectContaining({ code: "PRECONDITION_FAILED" }));
  expect(createApplicationBillingScope).toThrow(expect.objectContaining({ code: "PRECONDITION_FAILED" }));
  expect(createApplicationBillingRuntime).toThrow(expect.objectContaining({ code: "PRECONDITION_FAILED" }));
  expect(boundary.getDB).not.toHaveBeenCalled();
  expect(boundary.createDatabaseClient).not.toHaveBeenCalled();
});

test("both customer and staff resource validation use the installed adapter and keep live authorization first", async () => {
  const installed = install();
  const invocation = createBillingInvocation({ now: 123 });
  const scope = createApplicationBillingScope(invocation);
  expect(installed.createAdapters).toHaveBeenCalledExactlyOnceWith(invocation);
  expect(installed.createRuntime).toHaveBeenCalledExactlyOnceWith(invocation);
  expect(boundary.getDB).toHaveBeenCalledTimes(1);
  const target = { workspaceId: "workspace", resource: { kind: "library", id: "entry" } };
  expect(await createBillingAccess(scope).authorize({ target, intent: "read" })).toEqual({ target, actor: { kind: "user", id: "member" } });
  expect(await assertBillingResourceTarget({ target, adapters: scope.adapters })).toEqual(target);
  expect(installed.resourceOwner).toHaveBeenCalledTimes(2);
  boundary.authorize.mockRejectedValueOnce(new Error("live_denied"));
  await expect(createBillingAccess(scope).authorize({ target, intent: "purchase" })).rejects.toThrow("live_denied");
  expect(installed.resourceOwner).toHaveBeenCalledTimes(2);
  await expect(assertBillingResourceTarget({ target: { ...target, workspaceId: "foreign" }, adapters: scope.adapters })).rejects.toMatchObject({ code: "NOT_FOUND" });
});

test("maintenance keeps the selected runtime and original task instant across both ordered phases", async () => {
  const installed = install();
  const now = new Date(1_800_000_123_456);
  const maintenance = createApplicationBillingMaintenance({ now });
  await maintenance.recoverPayments();
  await maintenance.ensureDueGrants();
  expect(installed.createRuntime).toHaveBeenCalledExactlyOnceWith({ db: expect.any(Object), now: now.getTime() });
  expect(boundary.recover).toHaveBeenCalledExactlyOnceWith({ runtime: installed.runtime });
  expect(boundary.grants).toHaveBeenCalledExactlyOnceWith({ runtime: installed.runtime });
});

test("independent invocations do not retain a request database in the selected definition", () => {
  const installed = install();
  const first = createApplicationBillingScope({ now: 1 });
  const second = createApplicationBillingScope({ now: 2 });
  expect(first.runtime).toBe(installed.runtime);
  expect(second.runtime).toBe(installed.runtime);
  const [one, two] = installed.createRuntime.mock.calls.map(([input]) => input);
  expect(one?.db).not.toBe(two?.db);
  expect(one?.now).toBe(1);
  expect(two?.now).toBe(2);
});

function install() {
  const runtime = createTestBillingRuntime();
  const resourceOwner = vi.fn(async () => "workspace");
  const createAdapters = vi.fn<InstalledApplicationBilling["createAdapters"]>(() => ({ resources: [{ kind: "library", getWorkspaceId: resourceOwner }], capacities: [], meters: [] }));
  const createRuntime = vi.fn<InstalledApplicationBilling["createRuntime"]>(() => runtime);
  boundary.selection = {
    installed: true, createAdapters, createRuntime,
    createSubscriptions: vi.fn<InstalledApplicationBilling["createSubscriptions"]>(),
    isEnabled: () => true, isCheckoutEnabled: async () => true,
    getPortalConfigurationId: () => undefined, returnUrl: "https://selected.example.test/history",
    getCatalogRegistry: () => runtime.registry, getCatalogContentRegistry: vi.fn<InstalledApplicationBilling["getCatalogContentRegistry"]>(),
    getPaymentBindings: () => [], getConfiguredPriceIds: () => [], getProvider: vi.fn<InstalledApplicationBilling["getProvider"]>(),
    getProviderConfiguration: () => ({ mode: "test", scopeValid: true }),
    createCommerceProjection: vi.fn<InstalledApplicationBilling["createCommerceProjection"]>(),
  };
  return { runtime, resourceOwner, createAdapters, createRuntime };
}
