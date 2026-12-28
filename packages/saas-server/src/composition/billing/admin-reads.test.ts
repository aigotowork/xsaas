/** @aiPurpose Preserve native finance service guards, scoped queries and request-local composition. */
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { DEFAULT_LOCALE } from "@xsaas/app/config/i18n/config.ts";
import { DEFAULT_PLAN_ID, getPlan } from "@xsaas/app/config/constants/plans.ts";
import { createTestAdminBillingDependencies, createTestBillingRuntime } from "@xsaas/app/tests/fixtures/billing-runtime.ts";
import { ActionError } from "@xsaas/saas-server/contracts/action-error.ts";
import type { AdminFinanceReadInputs } from "@xsaas/saas-server/contracts/browser/admin-finance-reads.ts";
import type { AdminBillingDependencies } from "@xsaas/saas-server/modules/administration/billing/ports.ts";
import * as nativeAssets from "@xsaas/saas-server/modules/administration/billing/console/assets.ts";
import type { TeamBillingAdministration, TeamBillingRisk } from "@xsaas/saas-server/modules/administration/team-billing-admin/index.ts";
import { createCatalogRegistry } from "@xsaas/saas-server/modules/billing/catalog/registry.ts";
import { fixture as catalogFixture, ref } from "@xsaas/saas-server/modules/billing/catalog/tests/fixtures.ts";
import type { CommerceRuntime } from "@xsaas/saas-server/modules/billing/commerce/runtime.ts";
import type { BillingQueryPage, BillingQueryScope, BillingReviewObject } from "@xsaas/saas-server/modules/billing/queries/index.ts";
import { createAdminFinanceReadContext } from "./admin-reads";

const factories = vi.hoisted(() => ({
  billing: vi.fn<() => AdminBillingDependencies>(),
  teamBilling: vi.fn<() => TeamBillingAdministration>(),
}));

vi.mock("server-only", () => ({}));
vi.mock("./administration", () => ({ createApplicationAdminBillingDependencies: factories.billing }));
vi.mock("../teams/billing", () => ({ createApplicationTeamBillingAdministration: factories.teamBilling }));

beforeEach(() => {
  vi.resetAllMocks();
});
afterEach(() => {
  vi.restoreAllMocks();
});

test("denied admission cannot construct financial dependencies or provider services", async () => {
  const fixture = contextFixture();
  fixture.operation.authorize.mockRejectedValue(new ActionError("FORBIDDEN", { key: "Client.Errors.notAuthorized" }));
  await expect(createAdminFinanceReadContext({ operation: fixture.operation })).rejects.toMatchObject({ code: "FORBIDDEN" });
  expect(factories.billing).not.toHaveBeenCalled();
  expect(factories.teamBilling).not.toHaveBeenCalled();
  expect(fixture.listPurchases).not.toHaveBeenCalled();
});

test("admitted platform queries preserve observation time, scope, filters and cursor without starting a provider", async () => {
  const fixture = contextFixture();
  const { financeReads } = await createAdminFinanceReadContext({ operation: fixture.operation });
  const input: AdminFinanceReadInputs["readConsolePurchases"] = {
    scope: { kind: "platform" }, status: "paid", productRef: { id: "retained-product", revision: 7 },
    time: { from: fixture.runtime.now - 1000, until: fixture.runtime.now }, page: { limit: 25, cursor: "original-query-cursor" },
  };
  const result = await financeReads.readConsolePurchases(input);
  expect(result).toEqual(emptyPage({ scope: input.scope, now: fixture.runtime.now }));
  expect(fixture.listPurchases).toHaveBeenCalledExactlyOnceWith({ input, now: fixture.runtime.now });
  expect(fixture.requireAdmin).toHaveBeenCalled();
  expect(fixture.getWorkspace).not.toHaveBeenCalled();
  expect(fixture.checkoutProvider).not.toHaveBeenCalled();
  expect(fixture.recoveryProvider).not.toHaveBeenCalled();
});

test("native live-staff refusal still stops scoped data after outer transport admission", async () => {
  const fixture = contextFixture();
  const { financeReads } = await createAdminFinanceReadContext({ operation: fixture.operation });
  fixture.requireAdmin.mockRejectedValue(new ActionError("FORBIDDEN", { key: "Client.Errors.notAuthorized" }));
  await expect(financeReads.readConsolePurchases({ scope: { kind: "workspace", workspaceId: "workspace", includeResources: true } })).rejects.toMatchObject({ code: "FORBIDDEN" });
  expect(fixture.getWorkspace).not.toHaveBeenCalled();
  expect(fixture.listPurchases).not.toHaveBeenCalled();
});

test("review details pin review pagination to the original object's target and subject", async () => {
  const fixture = contextFixture();
  const object: BillingReviewObject = {
    subject: { kind: "payment", id: "payment-fact" }, target: { workspaceId: "actual-owner", resource: { kind: "project", id: "actual-project" } },
    status: "paid", sourceId: "purchase", createdAt: fixture.runtime.now - 100, updatedAt: fixture.runtime.now,
    occurredAt: fixture.runtime.now - 50, dueAt: null, nextAttemptAt: null, processedAt: fixture.runtime.now,
    code: null, requiresReview: true, evidence: "retained-evidence", providerObjectId: "provider-event",
  };
  fixture.getReviewObject.mockResolvedValue(object);
  const { financeReads } = await createAdminFinanceReadContext({ operation: fixture.operation });
  const input: AdminFinanceReadInputs["readAdminBillingReviewObject"] = {
    subject: object.subject,
    reviews: { scope: { kind: "platform" }, subject: { kind: "operation", id: "unrelated-operation" }, page: { limit: 10, cursor: "review-page" } },
  };
  const result = await financeReads.readAdminBillingReviewObject(input);
  expect(result?.object).toBe(object);
  expect(fixture.listReviews).toHaveBeenCalledExactlyOnceWith({ input: { ...input.reviews, scope: { kind: "target", target: object.target }, subject: object.subject }, now: fixture.runtime.now });
});

test("a missing review object cannot turn into an unscoped review population", async () => {
  const fixture = contextFixture();
  fixture.getReviewObject.mockResolvedValue(null);
  const { financeReads } = await createAdminFinanceReadContext({ operation: fixture.operation });
  expect(await financeReads.readAdminBillingReviewObject({ subject: { kind: "payment", id: "absent" }, reviews: { scope: { kind: "platform" } } })).toBeNull();
  expect(fixture.listReviews).not.toHaveBeenCalled();
});

test("catalog reads keep fixed identities and locale while form choices expose only published packages and wallets", async () => {
  const fixture = contextFixture();
  const { financeReads } = await createAdminFinanceReadContext({ operation: fixture.operation });
  const identity = { collection: "products" as const, ...ref("service-monthly") };
  const result = await financeReads.readCatalogDetail({ identity, locale: DEFAULT_LOCALE });
  expect(result?.entry.definition).toEqual(fixture.runtime.registry.getProduct(identity));
  expect(fixture.content.get).toHaveBeenCalledWith({ ...identity, locale: DEFAULT_LOCALE });
  expect(fixture.availability).toHaveBeenCalledOnce();
  expect(result?.readiness).toEqual({ status: "blocked", code: "product_not_for_sale" });
  expect(await financeReads.readBillingChoices({})).toEqual({ packages: fixture.runtime.registry.document.packages, wallets: fixture.runtime.registry.document.wallets });
  expect(fixture.checkoutProvider).not.toHaveBeenCalled();
  expect(fixture.recoveryProvider).not.toHaveBeenCalled();
});

test("workspace headers retain their native projection without returning extra stored fields", async () => {
  const fixture = contextFixture();
  const stored = { id: "workspace", name: "Workspace", slug: "workspace", providerSecret: "private-provider-token" };
  fixture.getWorkspace.mockResolvedValue(stored);
  const { financeReads } = await createAdminFinanceReadContext({ operation: fixture.operation });
  expect(await financeReads.readBillingWorkspaceHeader({ workspaceId: stored.id })).toEqual({ id: stored.id, name: stored.name, slug: stored.slug });
  expect(fixture.getWorkspace).toHaveBeenCalledWith({ workspaceId: stored.id });
});

test("a canonical resource target reaches the existing current-asset reader unchanged in meaning", async () => {
  const fixture = contextFixture();
  const target = { workspaceId: "workspace", resource: { kind: "project", id: "project" } };
  const result = {
    target, summary: { target, entitlements: [], grants: [] }, definitions: [], balances: [], persistedSources: [],
    evaluatedAt: fixture.runtime.now, resourcePresentation: "not_connected" as const, recovery: "exact_target_on_read" as const,
  };
  const read = vi.spyOn(nativeAssets, "readCurrentAssets").mockResolvedValue(result);
  const { financeReads } = await createAdminFinanceReadContext({ operation: fixture.operation });
  expect(await financeReads.readCurrentAssets(target)).toBe(result);
  expect(read).toHaveBeenCalledExactlyOnceWith({ dependencies: fixture.dependencies, input: { workspaceId: target.workspaceId, resourceKind: target.resource.kind, resourceId: target.resource.id } });
});

test("team risk uses the existing invoice fallback projection and never invokes cancellation", async () => {
  const fixture = contextFixture();
  const plan = getPlan(DEFAULT_PLAN_ID);
  const result: TeamBillingRisk = {
    teamId: "workspace", teamName: "Workspace", teamSlug: "workspace", planId: DEFAULT_PLAN_ID, plan,
    interval: null, subscriptionStatus: null, stripeSubscriptionId: null, memberCount: 3,
    openInvoices: { count: 0, totalAmount: 0, currency: null },
  };
  fixture.teamBilling.getTeamBillingRisk.mockResolvedValue(result);
  const { financeReads } = await createAdminFinanceReadContext({ operation: fixture.operation });
  expect(factories.teamBilling).not.toHaveBeenCalled();
  expect(await financeReads.getAdminTeamBillingRisk({ teamId: result.teamId })).toBe(result);
  expect(fixture.teamBilling.getTeamBillingRisk).toHaveBeenCalledExactlyOnceWith({ teamId: result.teamId });
  expect(fixture.teamBilling.cancelTeamSubscriptionAsAdmin).not.toHaveBeenCalled();
});

test("independent invocations obtain separate dependency graphs", async () => {
  const first = contextFixture();
  const second = contextFixture();
  factories.billing.mockReset().mockReturnValueOnce(first.dependencies).mockReturnValueOnce(second.dependencies);
  const firstContext = await createAdminFinanceReadContext({ operation: first.operation });
  const secondContext = await createAdminFinanceReadContext({ operation: second.operation });
  await firstContext.financeReads.readBillingWorkspaceHeader({ workspaceId: "first-workspace" });
  await secondContext.financeReads.readBillingWorkspaceHeader({ workspaceId: "second-workspace" });
  expect(factories.billing).toHaveBeenCalledTimes(2);
  expect(first.getWorkspace).toHaveBeenCalledExactlyOnceWith({ workspaceId: "first-workspace" });
  expect(second.getWorkspace).toHaveBeenCalledExactlyOnceWith({ workspaceId: "second-workspace" });
});

function contextFixture() {
  const requireAdmin = vi.fn<AdminBillingDependencies["requireAdmin"]>().mockResolvedValue({ actorId: "staff" });
  const getWorkspace = vi.fn<AdminBillingDependencies["getWorkspace"]>().mockImplementation(async ({ workspaceId }) => ({ id: workspaceId, name: "Workspace", slug: "workspace" }));
  const listPurchases = vi.fn<CommerceRuntime["repo"]["queries"]["listPurchases"]>().mockImplementation(async ({ input, now }) => emptyPage({ scope: input.scope, now }));
  const getReviewObject = vi.fn<CommerceRuntime["repo"]["reviews"]["getObject"]>();
  const listReviews = vi.fn<CommerceRuntime["repo"]["reviews"]["list"]>().mockImplementation(async ({ input, now }) => emptyPage({ scope: input.scope, now }));
  const runtime = createTestBillingRuntime({ registry: createCatalogRegistry(catalogFixture()), now: 1_800_000_000_123, repo: { queries: { listPurchases }, reviews: { getObject: getReviewObject, list: listReviews } } });
  const availability = vi.spyOn(runtime.checkout, "availability").mockResolvedValue({ requested: false, enabled: false });
  const content = { get: vi.fn<AdminBillingDependencies["content"]["get"]>().mockReturnValue(null) };
  const dependencies = createTestAdminBillingDependencies({ runtime, requireAdmin, getWorkspace, content });
  const checkoutProvider = vi.spyOn(runtime.checkout, "createProvider");
  const recoveryProvider = vi.spyOn(runtime.recovery, "createProvider");
  const teamBilling = {
    getTeamBillingRisk: vi.fn<TeamBillingAdministration["getTeamBillingRisk"]>(),
    cancelTeamSubscriptionAsAdmin: vi.fn<TeamBillingAdministration["cancelTeamSubscriptionAsAdmin"]>(),
  };
  factories.billing.mockReturnValue(dependencies);
  factories.teamBilling.mockReturnValue(teamBilling);
  const operation = {
    authorize: vi.fn(async () => null), getLocale: async () => DEFAULT_LOCALE,
    getAnalyticsAttribution: async () => ({ sourceSurface: "system" as const, contextId: null }),
  };
  return { operation, dependencies, runtime, requireAdmin, getWorkspace, content, listPurchases, getReviewObject, listReviews, availability, checkoutProvider, recoveryProvider, teamBilling };
}

function emptyPage({ scope, now }: { scope: BillingQueryScope; now: number }): BillingQueryPage<never> {
  return { items: [], nextCursor: null, evaluatedAt: now, scope, coverage: { basis: "stored_facts", complete: true, limitations: [] } };
}
