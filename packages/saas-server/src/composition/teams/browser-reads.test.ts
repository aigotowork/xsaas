/** @aiPurpose Preserve live workspace authorization and native read projections at the cookie HTTP composition boundary. */
import { beforeEach, expect, test, vi } from "vitest";
import { createApplicationWorkspaceReads } from "./browser-reads";
import { workspace } from "@xsaas/saas-server/modules/teams/tests/fixture.ts";
import { TEAM_PERMISSIONS } from "@xsaas/saas-server/modules/teams/policy/team-roles.ts";
import { createCatalogRegistry } from "@xsaas/saas-server/modules/billing/catalog/registry.ts";
import { fixture } from "@xsaas/saas-server/modules/billing/catalog/tests/fixtures.ts";
import type { CommerceRuntime } from "@xsaas/saas-server/modules/billing/commerce/index.ts";
import type { WorkspaceReads } from "@xsaas/saas-server/modules/teams/browser-read-contracts.ts";
import type { TeamMemberManagementData } from "@xsaas/saas-server/modules/teams/index.ts";
import type { TeamSubscriptionView } from "@xsaas/saas-server/modules/billing/subscriptions/contracts.ts";
import { DEFAULT_PLAN_ID, getPlan } from "@xsaas/app/config/constants/plans.ts";
import { fromStoredAddonQuantities } from "@xsaas/app/config/constants/addons.ts";

const boundary = vi.hoisted(() => ({
  authorize: vi.fn(async () => null), requirePermission: vi.fn(), hasPermission: vi.fn(), db: vi.fn(), team: vi.fn(),
  billingEnabled: vi.fn(), subscription: vi.fn(), trial: vi.fn(), runtime: vi.fn(), readiness: vi.fn(),
  apiKeys: vi.fn(), keyAvailability: vi.fn(), management: vi.fn(),
}));
vi.mock("server-only", () => ({}));
vi.mock("@xsaas/saas-cloudflare/database/index.ts", () => ({ getDB: boundary.db }));
vi.mock("@xsaas/saas-server/modules/teams/repository/index.ts", () => ({ createTeamRepo: () => ({ getTeam: boundary.team }) }));
vi.mock("@xsaas/saas-server/composition/teams/authority.ts", () => ({ requireTeamPermission: boundary.requirePermission, hasTeamPermission: boundary.hasPermission }));
vi.mock("@xsaas/saas-server/composition/billing/application.ts", () => ({ isApplicationBillingEnabled: boundary.billingEnabled }));
vi.mock("@xsaas/saas-server/composition/billing/subscriptions.ts", () => ({ getTeamSubscription: boundary.subscription, isTrialEligible: boundary.trial }));
vi.mock("@xsaas/saas-server/composition/billing/index.ts", () => ({ createApplicationBillingRuntime: boundary.runtime }));
vi.mock("@xsaas/saas-server/modules/billing/commerce/index.ts", () => ({ getReadiness: boundary.readiness }));
vi.mock("@xsaas/saas-server/composition/identity/index.ts", () => ({ createApplicationApiKeyService: () => ({ listTeamApiKeys: boundary.apiKeys }) }));
vi.mock("@xsaas/saas-server/composition/identity/api-key-availability.ts", () => ({ getApplicationApiKeyFeatureAvailability: boundary.keyAvailability }));
vi.mock("@xsaas/saas-server/composition/teams/index.ts", () => ({ createApplicationTeamService: () => ({ getTeamMemberManagementData: boundary.management }) }));

beforeEach(() => {
  vi.resetAllMocks();
  boundary.authorize.mockResolvedValue(null);
  boundary.requirePermission.mockResolvedValue({ userId: "trusted-actor", user: { id: "untrusted-nested-id" } });
  boundary.team.mockResolvedValue(workspace({ id: "team" }));
  boundary.hasPermission.mockResolvedValue(false);
  boundary.billingEnabled.mockReturnValue(false);
  const subscription: TeamSubscriptionView = { planId: DEFAULT_PLAN_ID, plan: getPlan(DEFAULT_PLAN_ID), status: null, interval: null,
    addons: fromStoredAddonQuantities(null), planExpiresAt: null, stripeSubscriptionId: null, cancelAtPeriodEnd: false, needsPaymentAction: false };
  boundary.subscription.mockResolvedValue(subscription);
});

test("constructing a view provider acquires no principal, database or billing runtime", () => {
  createReads();
  for (const collaborator of Object.values(boundary)) {
    expect(collaborator).not.toHaveBeenCalled();
  }
});

test.each<keyof WorkspaceReads>(["getTeamManagementView", "getWorkspaceBillingView", "getBillingCatalogOffers", "getTeamApiKeys"])("%s performs admission before acquiring services", async (method) => {
  boundary.authorize.mockRejectedValue(new Error("admission refused"));
  await expect(createReads()[method]({ teamId: "team" })).rejects.toThrow("admission refused");
  for (const [name, collaborator] of Object.entries(boundary)) {
    if (name !== "authorize") {
      expect(collaborator).not.toHaveBeenCalled();
    }
  }
});

test("management keeps native members, invitation visibility and the original workspace dates", async () => {
  const team = workspace({ id: "team" });
  const management: TeamMemberManagementData = { canRevokeInvitations: false, members: [], pendingInvitations: [] };
  boundary.team.mockResolvedValue(team);
  boundary.management.mockResolvedValue(management);
  const view = await createReads().getTeamManagementView({ teamId: team.id });
  expect(boundary.management).toHaveBeenCalledExactlyOnceWith(team.id);
  expect(view.team).toBe(team);
  expect(view.team.createdAt).toBe(team.createdAt);
  expect(view.members).toBe(management.members);
  expect(view.pendingInvitations).toBe(management.pendingInvitations);
  expect(view.canRevokeInvitations).toBe(false);
});

test("management does not read the team after its native live-access guard refuses", async () => {
  boundary.management.mockRejectedValue(new Error("dashboard permission required"));
  await expect(createReads().getTeamManagementView({ teamId: "team" })).rejects.toThrow("dashboard permission required");
  expect(boundary.db).not.toHaveBeenCalled();
  expect(boundary.team).not.toHaveBeenCalled();
});

test("a forbidden workspace cannot acquire its database, catalog or billing state", async () => {
  boundary.requirePermission.mockRejectedValue(new Error("membership revoked"));
  const reads = createReads();
  await expect(reads.getWorkspaceBillingView({ teamId: "team" })).rejects.toThrow("membership revoked");
  await expect(reads.getBillingCatalogOffers({ teamId: "team" })).rejects.toThrow("membership revoked");
  expect(boundary.db).not.toHaveBeenCalled();
  expect(boundary.team).not.toHaveBeenCalled();
  expect(boundary.subscription).not.toHaveBeenCalled();
  expect(boundary.runtime).not.toHaveBeenCalled();
});

test("disabled billing preserves the workspace view without subscription or trial I/O", async () => {
  const team = workspace({ id: "team", personalOwnerId: "owner", stripeCustomerId: "customer" });
  boundary.team.mockResolvedValue(team);
  const view = await createReads().getWorkspaceBillingView({ teamId: team.id });
  expect(boundary.requirePermission).toHaveBeenCalledExactlyOnceWith(team.id, TEAM_PERMISSIONS.ACCESS_DASHBOARD);
  expect(boundary.hasPermission).toHaveBeenCalledExactlyOnceWith(team.id, TEAM_PERMISSIONS.ACCESS_BILLING);
  expect(view).toEqual({ team: { id: team.id, name: team.name, slug: team.slug, kind: "personal", personalOwnerId: "owner", stripeCustomerId: "customer" },
    canManage: false, subscription: null, trialEligible: false, billingEnabled: false });
  expect(boundary.subscription).not.toHaveBeenCalled();
  expect(boundary.trial).not.toHaveBeenCalled();
});

test("trial eligibility uses the trusted guard actor and remains live on the next call", async () => {
  boundary.billingEnabled.mockReturnValue(true);
  boundary.trial.mockResolvedValue(true);
  const reads = createReads();
  expect(await reads.getWorkspaceBillingView({ teamId: "team" })).toMatchObject({ trialEligible: true, billingEnabled: true });
  expect(boundary.trial).toHaveBeenCalledExactlyOnceWith({ teamId: "team", userId: "trusted-actor" });
  expect(boundary.subscription).toHaveBeenCalledExactlyOnceWith("team");
  boundary.requirePermission.mockRejectedValueOnce(new Error("membership revoked"));
  await expect(reads.getWorkspaceBillingView({ teamId: "team" })).rejects.toThrow("membership revoked");
  expect(boundary.team).toHaveBeenCalledTimes(1);
  expect(boundary.trial).toHaveBeenCalledTimes(1);
});

test("a missing authorized workspace retains the native not-found error", async () => {
  boundary.team.mockResolvedValue(undefined);
  await expect(createReads().getWorkspaceBillingView({ teamId: "missing" })).rejects.toMatchObject({ code: "NOT_FOUND", messageKey: "Client.Dashboard.Teams.teamNotFound" });
  expect(boundary.subscription).not.toHaveBeenCalled();
  expect(boundary.trial).not.toHaveBeenCalled();
});

test("offers use the selected sales list and read checkout availability once per invocation", async () => {
  const document = fixture();
  const original = document.products[0];
  document.products.push({ ...original, id: "second-sale" }, { ...original, id: "retired" });
  document.sales.push({ id: "second", product: { id: "second-sale", revision: 1 } });
  const registry = createCatalogRegistry(document);
  const availability = vi.fn(async () => ({ requested: false, enabled: false }));
  boundary.runtime.mockReturnValue({ registry, checkout: { availability } });
  boundary.readiness.mockImplementation(async ({ runtime }: { runtime: CommerceRuntime }) => {
    await runtime.checkout.availability();
    return { status: "blocked", code: "product_not_for_sale" };
  });
  const reads = createReads();
  const result = await reads.getBillingCatalogOffers({ teamId: "team" });
  expect(boundary.requirePermission).toHaveBeenCalledExactlyOnceWith("team", TEAM_PERMISSIONS.ACCESS_BILLING);
  expect(result.offers.map(({ product }) => product.id)).toEqual([original.id, "second-sale"]);
  expect(result.offers.every(({ readiness }) => readiness.status === "blocked")).toBe(true);
  expect(availability).toHaveBeenCalledTimes(1);
  await reads.getBillingCatalogOffers({ teamId: "team" });
  expect(availability).toHaveBeenCalledTimes(2);
});

test("key recovery remains readable when issuance is unavailable, with no feature read after authorization denial", async () => {
  boundary.apiKeys.mockResolvedValue([]);
  boundary.keyAvailability.mockResolvedValue("unavailable");
  const reads = createReads();
  expect(await reads.getTeamApiKeys({ teamId: "team" })).toEqual({ apiKeys: [], featureState: "unavailable" });
  expect(boundary.apiKeys).toHaveBeenCalledExactlyOnceWith({ teamId: "team" });
  boundary.apiKeys.mockRejectedValueOnce(new Error("manage keys permission required"));
  await expect(reads.getTeamApiKeys({ teamId: "team" })).rejects.toThrow("manage keys permission required");
  expect(boundary.keyAvailability).toHaveBeenCalledTimes(1);
});

function createReads(): WorkspaceReads {
  return createApplicationWorkspaceReads({ operation: { authorize: boundary.authorize } });
}
