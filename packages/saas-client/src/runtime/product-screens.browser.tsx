/** @aiPurpose Preserve product admission, independent invitation feedback and Stripe return deep links. */
import { type ReactNode } from "react";
import { flushSync } from "react-dom";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { page } from "vitest/browser";
import { MemoryRouter, Route, Routes, useLocation } from "react-router";
import { ORPCError } from "@orpc/client";
import { AppIntlProvider } from "@xsaas/i18n/provider.tsx";
import { loadCatalog } from "@xsaas/i18n/message-catalogs.ts";
import { DEFAULT_LOCALE } from "@xsaas/app/config/i18n/config.ts";
import type { SessionValidationResult } from "@xsaas/saas-server/contracts/types.ts";
import { TEAM_PERMISSIONS } from "@xsaas/saas-server/modules/teams/policy/team-roles.ts";
import { formatDate } from "@xsaas/saas-server/runtime/utils/formatting/format-date.ts";
import { ProductSessionGate, ProductSessionRuntime } from "./product-session";
import { FeatureValidationProvider } from "./feature-validation-provider";
import { invalidateClientReads } from "./completion";
import { RouterNavigationProvider } from "./navigation";
import { useSessionStore } from "./state/session";
import { SidebarProvider } from "@xsaas/ui/components/navigation/sidebar.tsx";
import { TeamsScreen } from "../features/dashboard/teams/teams-screen";
import { TeamScreen } from "../features/dashboard/teams/team-screen";
import { CreateTeamForm } from "../features/dashboard/teams/create/_components/create-team-form";
import TeamInviteClientComponent from "../features/auth/team-invite/team-invite.client";
import { BillingScreen } from "../features/dashboard/billing/billing-screen";
import { HistoryScreen } from "../features/dashboard/billing/history/history-screen";
import { ApiMcpScreen, SessionsScreen } from "../features/settings/settings-screens";
import { apiKeyFixture, apiKeyDeliveryFixture, apiKeySecretFixture } from "../features/api-access/api-keys/api-key.fixture";
import "@xsaas/ui/index.css";

type AccountActions = typeof import("@xsaas/app/generated/browser/account.ts");
type KeyActions = typeof import("@xsaas/app/generated/browser/api-keys.ts");
type TeamActions = typeof import("@xsaas/app/generated/browser/teams.ts");
type IdentityActions = typeof import("@xsaas/app/generated/browser/identity.ts");
type SessionActions = typeof import("@xsaas/app/generated/browser/sessions.ts");
type WorkspaceActions = typeof import("@xsaas/app/generated/browser/workspaces.ts");

const reads = vi.hoisted(() => ({
  teams: vi.fn(), invitations: vi.fn(), billing: vi.fn(), history: vi.fn(), session: vi.fn(), config: vi.fn(),
  sessions: vi.fn(), publicSessions: vi.fn(), revokeSession: vi.fn(), sharedEnabled: true,
  keys: vi.fn<AccountActions["getApiKeysAction"]>(), apps: vi.fn<AccountActions["getConnectedAppsAction"]>(),
  createKey: vi.fn<KeyActions["createApiKeyAction"]>(),
  createTeam: vi.fn<TeamActions["createTeamAction"]>(), acceptTeam: vi.fn<IdentityActions["acceptTeamInviteAction"]>(),
  management: vi.fn<WorkspaceActions["getTeamManagementViewAction"]>(), teamKeys: vi.fn<WorkspaceActions["getTeamApiKeysAction"]>(),
}));
vi.mock("../hooks/use-fetch-session", () => ({ useFetchSession: () => reads.session }));
vi.mock("./state/public-config", async (importOriginal) => ({
  ...await importOriginal<typeof import("./state/public-config")>(), refreshPublicConfig: reads.config,
}));
vi.mock("@xsaas/app/generated/browser/client.ts", () => ({ browserActionClient: {
  listTeams: reads.teams, getTeam: reads.history, getBillingEntitlements: reads.history,
  listBillingUsage: reads.history, listBillingEvents: reads.history, listBillingPurchases: reads.history,
  listBillingFulfillments: reads.history, getBillingCatalogOffers: reads.history,
  listMySessions: reads.publicSessions,
} }));
vi.mock("@xsaas/app/generated/browser/sessions.ts", () => ({
  getMySessionsAction: reads.sessions, revokeMySessionAction: reads.revokeSession,
}));
vi.mock("@xsaas/app/generated/browser/account.ts", () => ({
  getApiKeysAction: reads.keys,
  getConnectedAppsAction: reads.apps,
  revokeConnectedAppAction: vi.fn<AccountActions["revokeConnectedAppAction"]>(),
} satisfies AccountActions));
vi.mock("@xsaas/app/generated/browser/api-keys.ts", () => ({
  createApiKeyAction: reads.createKey,
  updateApiKeyAction: vi.fn<KeyActions["updateApiKeyAction"]>(),
  revokeApiKeyAction: vi.fn<KeyActions["revokeApiKeyAction"]>(),
} satisfies KeyActions));
vi.mock("../features/shared/agent-connection/highlighted-code", () => ({ HighlightedCode: ({ code }: { code: string }) => <code>{code}</code> }));
vi.mock("@xsaas/app/generated/browser/workspaces.ts", () => ({
  getPendingInvitationsForCurrentUserAction: reads.invitations, acceptInvitationAction: vi.fn(),
  getWorkspaceBillingViewAction: reads.billing, getTeamManagementViewAction: reads.management, getTeamApiKeysAction: reads.teamKeys,
  updateSelectedTeamAction: vi.fn<WorkspaceActions["updateSelectedTeamAction"]>(),
} satisfies WorkspaceActions));
vi.mock("@xsaas/app/generated/browser/teams.ts", () => ({
  createTeamAction: reads.createTeam,
  createTeamInvitationAction: vi.fn<TeamActions["createTeamInvitationAction"]>(),
  revokeTeamInvitationAction: vi.fn<TeamActions["revokeTeamInvitationAction"]>(),
  removeTeamMemberAction: vi.fn<TeamActions["removeTeamMemberAction"]>(),
  updateTeamAction: vi.fn<TeamActions["updateTeamAction"]>(),
} satisfies TeamActions));
vi.mock("@xsaas/app/generated/browser/identity.ts", () => ({
  acceptTeamInviteAction: reads.acceptTeam,
  signInAction: vi.fn<IdentityActions["signInAction"]>(), signUpAction: vi.fn<IdentityActions["signUpAction"]>(),
  sendVerificationAction: vi.fn<IdentityActions["sendVerificationAction"]>(), signOutAction: vi.fn<IdentityActions["signOutAction"]>(),
} satisfies IdentityActions));
vi.mock("@xsaas/saas-server/modules/workspaces/policy/index.ts", async (importOriginal) => ({
  ...await importOriginal<typeof import("@xsaas/saas-server/modules/workspaces/policy/index.ts")>(),
  isSharedWorkspaceCreationEnabled: () => reads.sharedEnabled,
}));
vi.mock("../features/dashboard/billing/workspace-billing", () => ({ WorkspaceBilling: () => <p>billing-snapshot</p> }));

let root: Root;
let host: HTMLDivElement;
const messages = await loadCatalog(DEFAULT_LOCALE);
const initialState = useSessionStore.getInitialState();
const session = {
  kind: "cookie", id: "session", userId: "user", createdAt: 1000, expiresAt: Date.now() + 60_000,
  user: { id: "user", firstName: "Test", lastName: "User", email: "user@example.test", role: "user", emailVerified: true, emailVerifiedAt: new Date(1000), avatar: null, preferredLocale: null, bannedAt: null, createdAt: new Date(1000), updatedAt: new Date(1000) },
  teams: [{ id: "team", kind: "shared", name: "Workspace", slug: "workspace", role: { id: "role", name: "Member", isSystemRole: false }, permissions: ["access_dashboard", "access_billing"], planId: null, subscriptionStatus: null }], selectedTeam: "team",
} satisfies SessionValidationResult;
const createdTeam = {
  id: "created-team", kind: "shared", name: "New workspace", slug: "new-workspace", description: "New collaboration", avatarUrl: null,
  role: { id: "owner", name: "owner" },
} satisfies NonNullable<Awaited<ReturnType<TeamActions["createTeamAction"]>>["data"]>;
const ownerJoinedAt = new Date("2024-03-11T12:00:00Z");
const management = {
  team: {
    id: "team", name: "Workspace", slug: "workspace", description: "Team description", avatarUrl: null, personalOwnerId: null,
    createdAt: new Date("2024-03-10T12:00:00Z"), updatedAt: new Date("2024-04-10T12:00:00Z"), updateCounter: null,
    settings: null, billingEmail: null, subscriptionPlanId: null, planExpiresAt: null, stripeCustomerId: null,
    stripeSubscriptionId: null, subscriptionStatus: null, subscriptionInterval: null, subscriptionAddonIds: null,
    cancelAtPeriodEnd: 0, trialUsedAt: null,
  },
  members: [
    { id: "owner-member", userId: "user", roleId: "owner", roleName: null, isSystemRole: true, isActive: true,
      joinedAt: ownerJoinedAt, user: { id: "user", email: "owner@example.test", firstName: "Owner", lastName: "Member", avatar: null } },
    { id: "custom-member", userId: "custom-user", roleId: "custom-role", roleName: "Research reviewer", isSystemRole: false, isActive: false,
      joinedAt: null, user: { id: "custom-user", email: "reviewer@example.test", firstName: null, lastName: null, avatar: null } },
  ],
  pendingInvitations: [{ id: "pending-invite", email: "invitee@example.test", roleId: "member", roleName: null, isSystemRole: true,
    createdAt: new Date("2024-03-12T12:00:00Z"), expiresAt: new Date("2024-03-19T12:00:00Z") }],
  canRevokeInvitations: false,
} satisfies NonNullable<Awaited<ReturnType<WorkspaceActions["getTeamManagementViewAction"]>>["data"]>;

beforeEach(() => {
  vi.resetAllMocks();
  reads.sharedEnabled = true;
  reads.teams.mockResolvedValue([]);
  reads.invitations.mockResolvedValue({ data: [] });
  reads.sessions.mockResolvedValue({ data: [] });
  reads.revokeSession.mockResolvedValue({ data: { success: true } });
  reads.session.mockResolvedValue(undefined);
  reads.keys.mockResolvedValue({ data: { apiKeys: [], featureState: "enabled" } });
  reads.apps.mockResolvedValue({ data: [] });
  reads.createKey.mockResolvedValue({ data: { key: apiKeyDeliveryFixture, secret: apiKeySecretFixture } });
  reads.createTeam.mockResolvedValue({ data: createdTeam });
  reads.acceptTeam.mockResolvedValue({ data: { success: true, teamId: createdTeam.id, teamSlug: createdTeam.slug } });
  reads.management.mockResolvedValue({ data: management });
  reads.teamKeys.mockResolvedValue({ data: { apiKeys: [], featureState: "enabled" } });
  useSessionStore.setState(initialState, true);
  useSessionStore.getState().setSession(session);
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
});
afterEach(() => {
  flushSync(() => root.unmount());
  host.remove();
  useSessionStore.setState(initialState, true);
  vi.useRealTimers();
});

function LocationProbe() {
  const location = useLocation();
  return <output data-location>{location.pathname}{location.search}</output>;
}

function mount({ children, path = "/dashboard/teams", workspace = true }: { children: ReactNode; path?: string; workspace?: boolean }) {
  const content = workspace ? <ProductSessionGate>{children}</ProductSessionGate> : children;
  flushSync(() => root.render(<AppIntlProvider locale={DEFAULT_LOCALE} messages={messages}>
    <FeatureValidationProvider><MemoryRouter initialEntries={[path]}><RouterNavigationProvider>
      <Routes><Route path="/sign-in" element={null} /><Route path="*" element={<SidebarProvider>{content}</SidebarProvider>} /></Routes><LocationProbe />
    </RouterNavigationProvider></MemoryRouter></FeatureValidationProvider>
  </AppIntlProvider>));
}

test("teams and invitations start independently, and an invitation failure retains the team empty state", async () => {
  const teams = Promise.withResolvers<[]>();
  const invitations = Promise.withResolvers<{ serverError: { code: string; message: string } }>();
  reads.teams.mockReturnValueOnce(teams.promise);
  reads.invitations.mockReturnValueOnce(invitations.promise);
  mount({ children: <TeamsScreen /> });
  await expect.poll(() => [reads.teams.mock.calls.length, reads.invitations.mock.calls.length]).toEqual([1, 1]);
  invitations.resolve({ serverError: { code: "SERVICE_UNAVAILABLE", message: "Unavailable" } });
  teams.resolve([]);
  await expect.poll(() => host.textContent).toContain(messages.Client.Dashboard.Teams.emptyTitle);
  expect(host.textContent).toContain(messages.Client.Dashboard.Teams.fetchInvitationsError);
});

test("a failed team read never appears as an empty team list", async () => {
  reads.teams.mockRejectedValueOnce(new Error("transport unavailable"));
  mount({ children: <TeamsScreen /> });
  await expect.poll(() => host.textContent).toContain(messages.Client.Errors.pageErrorTitle);
  expect(host.textContent).not.toContain(messages.Client.Dashboard.Teams.emptyTitle);
});

test("feature-off skips invitations and takes empty shared workspaces back to the dashboard", async () => {
  reads.sharedEnabled = false;
  mount({ children: <TeamsScreen /> });
  await expect.poll(() => host.querySelector("[data-location]")?.textContent).toBe("/dashboard");
  expect(reads.invitations).not.toHaveBeenCalled();
});

test.each(["create", "invite"] as const)("%s waits for authoritative membership before one canonical team navigation", async (kind) => {
  const pending = Promise.withResolvers<void>();
  reads.session.mockReturnValue(pending.promise);
  await startMembershipFlow(kind);
  await expect.poll(() => reads.session.mock.calls.length).toBe(1);
  expect(reads.session).toHaveBeenCalledWith({ reason: "mutation" });
  expect(host.querySelector("[data-location]")?.textContent).toBe(membershipEntryPath(kind));
  expect(reads.management).not.toHaveBeenCalled();
  if (kind === "create") {
    const submit = page.getByRole("button", { name: messages.Client.Dashboard.Teams.createTeam, exact: true });
    await expect.element(submit).toBeDisabled();
    const submitButton = submit.element();
    if (!(submitButton instanceof HTMLButtonElement)) {
      throw new Error("team_creation_submit_must_be_native_button");
    }
    submitButton.click();
    expect(reads.createTeam).toHaveBeenCalledExactlyOnceWith({ body: { name: createdTeam.name, description: createdTeam.description } });
  } else {
    await expect.element(page.getByText(messages.Client.Auth.TeamInvite.acceptingTitle, { exact: true })).toBeVisible();
    expect(reads.acceptTeam).toHaveBeenCalledExactlyOnceWith({ token: "native-invitation-token" });
  }
  flushSync(() => useSessionStore.getState().setSession(sessionWithCreatedMembership()));
  pending.resolve();
  await expect.poll(() => host.querySelector("[data-location]")?.textContent).toBe(`/dashboard/teams/${createdTeam.slug}`);
  await expect.element(page.getByRole("heading", { name: createdTeam.name, level: 1, exact: true })).toBeVisible();
  expect(reads.management).toHaveBeenCalledExactlyOnceWith({ teamId: createdTeam.id }, { signal: expect.any(AbortSignal) });
  expect(reads.session).toHaveBeenCalledTimes(1);
  expect(kind === "create" ? reads.createTeam : reads.acceptTeam).toHaveBeenCalledTimes(1);
});

test("a host-admitted invitation loads the real session when no browser snapshot exists", async () => {
  useSessionStore.setState(initialState, true);
  const pending = Promise.withResolvers<void>();
  reads.session.mockReturnValue(pending.promise);
  await startMembershipFlow("invite");
  await expect.poll(() => reads.session.mock.calls.length).toBe(1);
  expect(reads.session).toHaveBeenCalledWith({ reason: "mutation" });
  expect(reads.management).not.toHaveBeenCalled();
  flushSync(() => useSessionStore.getState().setSession(sessionWithCreatedMembership()));
  pending.resolve();
  await expect.element(page.getByRole("heading", { name: createdTeam.name, level: 1, exact: true })).toBeVisible();
  expect(reads.acceptTeam).toHaveBeenCalledTimes(1);
  expect(useSessionStore.getState().hasHydratedSessionFromServer).toBe(false);
});

test.each(["create", "invite"] as const)("%s never navigates to private detail or replays a committed mutation after a session read failure", async (kind) => {
  const pending = Promise.withResolvers<void>();
  reads.session.mockReturnValue(pending.promise);
  await startMembershipFlow(kind);
  await expect.poll(() => reads.session.mock.calls.length).toBe(1);
  flushSync(() => useSessionStore.getState().clearSession());
  await releaseMembershipResponse(pending);
  if (kind === "create") {
    await expect.poll(() => host.querySelector("[data-location]")?.textContent).toContain("/sign-in?redirect=");
  } else {
    await expect.element(page.getByText(messages.Client.Errors.unexpected, { exact: true })).toBeVisible();
    expect(host.querySelector("[data-location]")?.textContent).toBe(membershipEntryPath(kind));
    expect(host.textContent).not.toContain(messages.Client.Auth.TeamInvite.errorExpiredOrRevoked);
  }
  expect(reads.management).not.toHaveBeenCalled();
  expect(reads.session).toHaveBeenCalledTimes(1);
  expect(kind === "create" ? reads.createTeam : reads.acceptTeam).toHaveBeenCalledTimes(1);
});

test.each(["create", "invite"] as const)("%s ignores an obsolete navigation after a pending session read outlives its signed identity", async (kind) => {
  const pending = Promise.withResolvers<void>();
  reads.session.mockReturnValue(pending.promise);
  await startMembershipFlow(kind);
  await expect.poll(() => reads.session.mock.calls.length).toBe(1);
  flushSync(() => useSessionStore.getState().setSession({ ...session, id: "replacement-session" }));
  await releaseMembershipResponse(pending);
  if (kind === "create") {
    await expect.element(page.getByRole("button", { name: messages.Client.Dashboard.Teams.createTeam, exact: true })).toBeDisabled();
  } else {
    await expect.element(page.getByText(messages.Client.Errors.unexpected, { exact: true })).toBeVisible();
  }
  expect(host.querySelector("[data-location]")?.textContent).toBe(membershipEntryPath(kind));
  expect(reads.management).not.toHaveBeenCalled();
  expect(kind === "create" ? reads.createTeam : reads.acceptTeam).toHaveBeenCalledTimes(1);
});

test.each(["create", "invite"] as const)("%s does not reconcile a newly signed identity when an older mutation acknowledgment arrives", async (kind) => {
  const pending = Promise.withResolvers<void>();
  reads.createTeam.mockImplementationOnce(async () => {
    await pending.promise;
    return { data: createdTeam };
  });
  reads.acceptTeam.mockImplementationOnce(async () => {
    await pending.promise;
    return { data: { success: true, teamId: createdTeam.id, teamSlug: createdTeam.slug } };
  });
  await startMembershipFlow(kind);
  await expect.poll(() => (kind === "create" ? reads.createTeam : reads.acceptTeam).mock.calls.length).toBe(1);
  flushSync(() => useSessionStore.getState().setSession({ ...session, id: "replacement-session" }));
  await releaseMembershipResponse(pending);
  expect(host.querySelector("[data-location]")?.textContent).toBe(membershipEntryPath(kind));
  expect(reads.session).not.toHaveBeenCalled();
  expect(reads.management).not.toHaveBeenCalled();
  expect(kind === "create" ? reads.createTeam : reads.acceptTeam).toHaveBeenCalledTimes(1);
});

test.each(["create", "invite"] as const)("%s cannot navigate after its caller unmounts during membership reconciliation", async (kind) => {
  const pending = Promise.withResolvers<void>();
  reads.session.mockReturnValue(pending.promise);
  await startMembershipFlow(kind);
  await expect.poll(() => reads.session.mock.calls.length).toBe(1);
  mount({ children: <p>replacement-content</p>, workspace: false });
  flushSync(() => useSessionStore.getState().setSession(sessionWithCreatedMembership()));
  await releaseMembershipResponse(pending);
  await expect.poll(() => host.textContent).toContain("replacement-content");
  expect(host.querySelector("[data-location]")?.textContent).toBe(membershipEntryPath(kind));
  expect(reads.management).not.toHaveBeenCalled();
  expect(kind === "create" ? reads.createTeam : reads.acceptTeam).toHaveBeenCalledTimes(1);
});

test("a native invitation refusal preserves its precise feedback without a session read or acceptance replay", async () => {
  reads.acceptTeam.mockResolvedValueOnce({ serverError: { code: "BAD_REQUEST", message: messages.Client.Dashboard.Teams.errorInvitationExpired } });
  await startMembershipFlow("invite");
  await expect.element(page.getByText(messages.Client.Dashboard.Teams.errorInvitationExpired, { exact: true })).toBeVisible();
  expect(host.querySelector("[data-location]")?.textContent).toBe(membershipEntryPath("invite"));
  expect(reads.session).not.toHaveBeenCalled();
  expect(reads.management).not.toHaveBeenCalled();
  expect(reads.acceptTeam).toHaveBeenCalledTimes(1);
});

test.each([{ manage: false, revoke: false }, { manage: true, revoke: false }, { manage: true, revoke: true }])("team detail preserves native facts and independent management/revoke admission %j", async ({ manage, revoke }) => {
  const permissions = manage ? [...session.teams[0].permissions, TEAM_PERMISSIONS.EDIT_TEAM_SETTINGS, TEAM_PERMISSIONS.INVITE_MEMBERS, TEAM_PERMISSIONS.REMOVE_MEMBERS, TEAM_PERMISSIONS.MANAGE_API_KEYS] : session.teams[0].permissions;
  useSessionStore.getState().setSession({ ...session, teams: [{ ...session.teams[0], permissions }] });
  reads.management.mockResolvedValueOnce({ data: { ...management, canRevokeInvitations: revoke } });
  mount({ path: "/dashboard/teams/workspace", children: <Routes><Route path="/dashboard/teams/:teamSlug" element={<TeamScreen />} /></Routes> });
  const copy = messages.Client.Dashboard.Teams;
  await expect.element(page.getByRole("heading", { name: management.team.name, level: 1, exact: true })).toBeVisible();
  for (const value of [management.team.description, management.members[0].user.email, management.members[1].roleName,
    copy.roleOwner, copy.statusActive, copy.statusInactive, copy.notJoined, management.pendingInvitations[0].email,
    formatDate(management.team.createdAt, DEFAULT_LOCALE), formatDate(ownerJoinedAt, DEFAULT_LOCALE),
    formatDate(management.pendingInvitations[0].createdAt, DEFAULT_LOCALE),
    formatDate(management.pendingInvitations[0].expiresAt, DEFAULT_LOCALE), copy.statusPending]) {
    expect(host.textContent).toContain(value);
  }
  expect(reads.management).toHaveBeenCalledExactlyOnceWith({ teamId: "team" }, { signal: expect.any(AbortSignal) });
  expect(host.querySelectorAll("th")).toHaveLength(10 + Number(manage) + Number(revoke));
  if (manage) {
    await expect.element(page.getByRole("button", { name: copy.renameTeam, exact: true })).toBeVisible();
    await expect.element(page.getByRole("button", { name: copy.inviteMembers, exact: true })).toBeVisible();
    await expect.element(page.getByRole("button", { name: copy.cannotRemoveMember, exact: true })).toHaveAttribute("aria-disabled", "true");
    await expect.poll(() => reads.teamKeys.mock.calls.length).toBe(1);
  } else {
    expect(host.textContent).not.toContain(copy.renameTeam);
    expect(host.textContent).not.toContain(copy.inviteMembers);
    expect(reads.teamKeys).not.toHaveBeenCalled();
  }
  const revokeLabel = copy.revokeInvitationFor.replace("{email}", management.pendingInvitations[0].email);
  const revokeButton = page.getByRole("button", { name: revokeLabel, exact: true });
  if (revoke) {
    await expect.element(revokeButton).toBeVisible();
  } else {
    await expect.element(revokeButton).not.toBeInTheDocument();
  }
});

test.each([false, true])("empty team tables retain their native action-column span with removal permission %s", async (remove) => {
  const permissions = remove ? [...session.teams[0].permissions, TEAM_PERMISSIONS.REMOVE_MEMBERS] : session.teams[0].permissions;
  useSessionStore.getState().setSession({ ...session, teams: [{ ...session.teams[0], permissions }] });
  reads.management.mockResolvedValueOnce({ data: { ...management, members: [], pendingInvitations: [] } });
  mount({ path: "/dashboard/teams/workspace", children: <Routes><Route path="/dashboard/teams/:teamSlug" element={<TeamScreen />} /></Routes> });
  await expect.element(page.getByRole("cell", { name: messages.Client.Dashboard.Teams.noMembersFound, exact: true })).toHaveAttribute("colspan", remove ? "6" : "5");
  expect(host.querySelectorAll("table")).toHaveLength(1);
  expect(host.textContent).not.toContain(messages.Client.Dashboard.Teams.pendingInvitationsTitle);
});

function membershipEntryPath(kind: "create" | "invite") {
  return kind === "create" ? "/dashboard/teams/create" : "/team-invite?token=native-invitation-token";
}

async function startMembershipFlow(kind: "create" | "invite") {
  reads.management.mockResolvedValue({ data: { ...management, team: { ...management.team, id: createdTeam.id, name: createdTeam.name, slug: createdTeam.slug } } });
  mount({ path: membershipEntryPath(kind), workspace: kind === "create", children: <Routes>
    <Route path="/dashboard/teams/create" element={<CreateTeamForm />} />
    <Route path="/team-invite" element={<TeamInviteClientComponent />} />
    <Route path="/dashboard/teams/:teamSlug" element={<TeamScreen />} />
  </Routes> });
  if (kind === "create") {
    const copy = messages.Client.Dashboard.Teams;
    await page.getByRole("textbox", { name: copy.formNameLabel, exact: true }).fill(createdTeam.name);
    await page.getByRole("textbox", { name: copy.formDescriptionLabel, exact: true }).fill(createdTeam.description);
    await page.getByRole("button", { name: copy.createTeam, exact: true }).click();
  }
}

function sessionWithCreatedMembership(): SessionValidationResult {
  return { ...session, selectedTeam: createdTeam.id, teams: [...session.teams, {
    ...session.teams[0], id: createdTeam.id, name: createdTeam.name, slug: createdTeam.slug,
  }] };
}

async function releaseMembershipResponse(pending: ReturnType<typeof Promise.withResolvers<void>>) {
  pending.resolve();
  await pending.promise;
  // Observe after the awaiting caller and its scheduled navigation have had a render opportunity.
  await new Promise<void>((resolve) => {
    requestAnimationFrame(() => resolve());
  });
}

test("the anonymous gate starts no team, invitation, billing or session reads", async () => {
  useSessionStore.getState().clearSession();
  mount({ children: <><TeamsScreen /><BillingScreen /><HistoryScreen /><SessionsScreen /></> });
  await expect.poll(() => host.querySelector("[data-location]")?.textContent).toContain("/sign-in?redirect=");
  expect(reads.teams).not.toHaveBeenCalled();
  expect(reads.invitations).not.toHaveBeenCalled();
  expect(reads.billing).not.toHaveBeenCalled();
  expect(reads.history).not.toHaveBeenCalled();
  expect(reads.sessions).not.toHaveBeenCalled();
  expect(reads.publicSessions).not.toHaveBeenCalled();
});

test("acknowledged sign-out removes private content without replacing its document-exit destination", async () => {
  const pending = Promise.withResolvers<Awaited<ReturnType<SessionActions["getMySessionsAction"]>>>();
  reads.sessions.mockReturnValueOnce(pending.promise);
  const path = "/settings/sessions?standalone=1";
  mount({ children: <><SessionsScreen /><p>private-content</p></>, path });
  await expect.poll(() => reads.sessions.mock.calls.length).toBe(1);
  expect(host.textContent).toContain("private-content");

  flushSync(() => useSessionStore.getState().clearSession({ reason: "sign-out" }));
  expect(host.textContent).not.toContain("private-content");
  expect(host.querySelector('[aria-busy="true"]')).not.toBeNull();
  expect(host.querySelector("[data-location]")?.textContent).toBe(path);
  pending.resolve({ data: [] });
  await pending.promise;
  await new Promise<void>((resolve) => {
    requestAnimationFrame(() => resolve());
  });
  flushSync(() => useSessionStore.getState().setSession(null));
  expect(host.querySelector("[data-location]")?.textContent).toBe(path);
  expect(reads.sessions).toHaveBeenCalledTimes(1);
  expect(reads.session).not.toHaveBeenCalled();
  expect(useSessionStore.getState()).toMatchObject({ session: null, sessionExit: "sign-out" });
});

test("a gate mounted during acknowledged document exit starts no bootstrap or private reads", () => {
  useSessionStore.getState().clearSession({ reason: "sign-out" });
  const path = "/settings/sessions?standalone=1";
  mount({ path, children: <><TeamsScreen /><BillingScreen /><HistoryScreen /><SessionsScreen /></> });
  expect(host.querySelector("[data-location]")?.textContent).toBe(path);
  expect(host.querySelector('[aria-busy="true"]')).not.toBeNull();
  expect(reads.session).not.toHaveBeenCalled();
  expect(reads.teams).not.toHaveBeenCalled();
  expect(reads.invitations).not.toHaveBeenCalled();
  expect(reads.billing).not.toHaveBeenCalled();
  expect(reads.history).not.toHaveBeenCalled();
  expect(reads.sessions).not.toHaveBeenCalled();
});

test.each(["clear", "anonymous-read"] as const)("ordinary %s still redirects a revoked identity with its private return context", async (cause) => {
  const path = "/settings/sessions?standalone=1";
  mount({ children: <><SessionsScreen /><p>private-content</p></>, path });
  await expect.poll(() => reads.sessions.mock.calls.length).toBe(1);
  flushSync(() => {
    if (cause === "clear") {
      useSessionStore.getState().clearSession();
    } else {
      useSessionStore.getState().setSession(null);
    }
  });
  await expect.poll(() => host.querySelector("[data-location]")?.textContent).toBe(`/sign-in?redirect=${encodeURIComponent(path)}`);
  expect(useSessionStore.getState().sessionExit).toBeNull();
  expect(host.textContent).not.toContain("private-content");
  expect(reads.sessions).toHaveBeenCalledTimes(1);
});

test.each(["cold", "optional-complete"])("%s no-hint bootstrap withholds private reads and inherited anonymous redirects", async (ordering) => {
  useSessionStore.setState(initialState, true);
  if (ordering === "optional-complete") {
    useSessionStore.getState().setSession(null);
  }
  const pending = Promise.withResolvers<void>();
  reads.session.mockImplementation(async () => {
    await pending.promise;
    useSessionStore.getState().setSession(session);
  });
  mount({ children: <TeamsScreen />, path: "/dashboard/teams?source=direct" });
  expect(host.querySelector("[data-location]")?.textContent).toBe("/dashboard/teams?source=direct");
  expect(reads.teams).not.toHaveBeenCalled();
  expect(reads.invitations).not.toHaveBeenCalled();
  expect(reads.session).toHaveBeenCalledExactlyOnceWith({ reason: "workspace" });
  pending.resolve();
  await expect.poll(() => reads.teams.mock.calls.length).toBe(1);
  expect(host.querySelector("[data-location]")?.textContent).toBe("/dashboard/teams?source=direct");
  expect(useSessionStore.getState().hasHydratedSessionFromServer).toBe(false);
});

test("a required anonymous bootstrap redirects only after completion with the original query", async () => {
  useSessionStore.getState().setSession(null);
  const pending = Promise.withResolvers<void>();
  reads.session.mockReturnValue(pending.promise);
  mount({ children: <TeamsScreen />, path: "/dashboard/teams?source=direct" });
  expect(host.querySelector("[data-location]")?.textContent).toBe("/dashboard/teams?source=direct");
  expect(reads.teams).not.toHaveBeenCalled();
  pending.resolve();
  await expect.poll(() => host.querySelector("[data-location]")?.textContent).toBe("/sign-in?redirect=%2Fdashboard%2Fteams%3Fsource%3Ddirect");
  expect(reads.teams).not.toHaveBeenCalled();
  expect(reads.invitations).not.toHaveBeenCalled();
});

test("native self-session metadata survives the HTTP screen and revoking another device refreshes the same read", async () => {
  const current = {
    id: "current-device", createdAt: 1000, expiresAt: Date.now() + 60_000, isCurrentSession: true,
    parsedUserAgent: {
      browser: { name: "Mobile Safari", version: "18.4" },
      device: { vendor: "Apple", model: "iPhone", type: "mobile" }, os: { name: "iOS", version: "18.4.1" },
    },
  };
  const other = { ...current, id: "other-device", isCurrentSession: false, parsedUserAgent: {
    browser: { name: "Firefox", version: "138.0" }, device: {}, os: { name: "Linux" },
  } };
  reads.sessions.mockResolvedValueOnce({ data: [current, other] }).mockResolvedValue({ data: [current] });
  mount({ path: "/settings/sessions", children: <SessionsScreen /> });
  await expect.poll(() => host.textContent).toContain("Firefox 138.0");
  for (const value of ["Mobile Safari", "18.4", "Apple", "iPhone", "iOS", "18.4.1"]) {
    expect(host.textContent).toContain(value);
  }
  expect(reads.sessions).toHaveBeenCalledExactlyOnceWith(undefined, { signal: expect.any(AbortSignal) });
  expect(reads.publicSessions).not.toHaveBeenCalled();
  const labels = messages.Client.Settings.Sessions;
  await page.getByRole("button", { name: labels.deleteSession, exact: true }).click();
  await page.getByRole("dialog").getByRole("button", { name: labels.deleteSession, exact: true }).click();
  await expect.poll(() => reads.revokeSession.mock.calls.length).toBe(1);
  expect(reads.revokeSession).toHaveBeenCalledWith({ params: { sessionId: "other-device" } });
  await expect.poll(() => reads.sessions.mock.calls.length).toBe(2);
  await expect.poll(() => host.textContent).toContain("18.4.1");
  expect(host.textContent).not.toContain("Firefox");
  expect(reads.publicSessions).not.toHaveBeenCalled();
});

test("a native self-session read failure remains recoverable without falling back to the reduced public DTO", async () => {
  reads.sessions.mockResolvedValueOnce({ serverError: { code: "SERVICE_UNAVAILABLE", message: "Native sessions unavailable" } });
  mount({ path: "/settings/sessions", children: <SessionsScreen /> });
  await expect.poll(() => host.textContent).toContain("Native sessions unavailable");
  expect(host.textContent).not.toContain(messages.Client.Settings.Device.unknownVersion);
  expect(reads.publicSessions).not.toHaveBeenCalled();
});

test("invalid history filters and missing billing membership start no history reads", async () => {
  mount({ children: <HistoryScreen />, path: "/dashboard/billing/history?workspaceId=team&from=invalid" });
  await expect.poll(() => host.textContent).toContain(messages.Client.BillingPlatform.errorInvalidFilters);
  expect(reads.history).not.toHaveBeenCalled();
  useSessionStore.getState().setSession({ ...session, teams: [] });
  await expect.poll(() => host.textContent).toContain(messages.Client.BillingPlatform.noPermission);
  expect(reads.history).not.toHaveBeenCalled();
});

test.each(["local-filter", "native-cursor"])("%s history failure restores the authorized workspace reset", async (failure) => {
  const query = failure === "local-filter" ? "from=invalid" : "cursor=invalid-cursor";
  if (failure === "native-cursor") {
    reads.history.mockRejectedValueOnce(new ORPCError("BAD_REQUEST", { message: messages.Client.BillingPlatform.errorInvalidFilters }));
  }
  mount({ children: <HistoryScreen />, path: `/dashboard/billing/history?workspaceId=team&${query}` });
  await expect.poll(() => host.textContent).toContain(messages.Client.BillingPlatform.errorInvalidFilters);
  const reset = page.getByRole("link", { name: messages.Client.BillingPlatform.reset, exact: true });
  const resetAnchor = reset.element();
  if (!(resetAnchor instanceof HTMLAnchorElement)) {
    throw new Error("history_reset_must_be_native_anchor");
  }
  expect(new URL(resetAnchor.href).searchParams.get("workspaceId")).toBe("team");
  if (failure === "local-filter") {
    expect(reads.history).not.toHaveBeenCalled();
  }
  successfulHistoryReads();
  await reset.click();
  await expect.poll(() => host.querySelector("[data-location]")?.textContent).toBe("/dashboard/billing/history?workspaceId=team");
  await expect.poll(() => host.textContent).toContain(messages.Client.BillingPlatform.description);
  expect(host.textContent).toContain(messages.Client.BillingPlatform.disabled);
});

test("unexpected history failures stay explicit rather than becoming disabled or empty success", async () => {
  reads.history.mockRejectedValueOnce(new ORPCError("INTERNAL_SERVER_ERROR", { message: "Native history unavailable" }));
  mount({ children: <HistoryScreen />, path: "/dashboard/billing/history?workspaceId=team" });
  await expect.poll(() => host.textContent).toContain("Native history unavailable");
  expect(host.textContent).not.toContain(messages.Client.BillingPlatform.disabled);
  expect(host.textContent).not.toContain(messages.Client.BillingPlatform.description);
});

function successfulHistoryReads() {
  reads.history.mockResolvedValueOnce({ id: "team", kind: "shared", name: "Workspace", slug: "workspace" })
    .mockResolvedValueOnce({ enabled: false, target: { workspaceId: "team" }, entitlements: [], grants: [], balances: [] })
    .mockResolvedValueOnce({ items: [], nextCursor: null })
    .mockResolvedValueOnce({ items: [], nextCursor: null })
    .mockResolvedValueOnce({ items: [], nextCursor: null })
    .mockResolvedValueOnce({ offers: [] });
}

test("committed key metadata survives pending and failed post-ack refresh and reconciles with the successful list", async () => {
  const pending = Promise.withResolvers<Awaited<ReturnType<AccountActions["getApiKeysAction"]>>>();
  reads.keys.mockResolvedValueOnce({ data: { apiKeys: [], featureState: "enabled" } })
    .mockReturnValueOnce(pending.promise).mockResolvedValue({ data: { apiKeys: [], featureState: "enabled" } });
  mount({ children: <ApiMcpScreen />, path: "/settings/api-mcp" });
  await submitAccountKey();
  const copy = messages.Client.Settings.ApiKeys;
  const delivery = page.getByRole("dialog", { name: copy.secretTitle, exact: true });
  await expect.element(delivery.getByText(apiKeySecretFixture, { exact: true })).toBeVisible();
  expect(reads.keys).toHaveBeenCalledTimes(1);
  await delivery.getByRole("button", { name: copy.secretDone, exact: true }).click();
  await expect.poll(() => reads.keys.mock.calls.length).toBe(2);
  await expect.element(page.getByRole("heading", { name: apiKeyFixture.name, exact: true })).toBeVisible();
  expect(document.body.textContent).not.toContain(apiKeySecretFixture);
  pending.resolve({ serverError: { code: "SERVICE_UNAVAILABLE", message: "Metadata refresh unavailable" } });
  await expect.poll(() => host.textContent).toContain("Metadata refresh unavailable");
  await expect.element(page.getByRole("heading", { name: apiKeyFixture.name, exact: true })).toBeVisible();
  expect(reads.createKey).toHaveBeenCalledTimes(1);
  await page.getByRole("button", { name: messages.Client.Errors.retry, exact: true }).click();
  await expect.poll(() => reads.keys.mock.calls.length).toBe(3);
  await expect.poll(() => host.textContent).not.toContain(apiKeyFixture.name);
  expect(host.textContent).toContain(copy.emptyTitle);
  expect(document.body.textContent).not.toContain(apiKeySecretFixture);
  expect(reads.createKey).toHaveBeenCalledTimes(1);
});

test.each(["FORBIDDEN", "NOT_AUTHORIZED"])("%s metadata refusal clears safe snapshots before a later network failure", async (code) => {
  reads.keys.mockResolvedValueOnce({ data: { apiKeys: [apiKeyFixture], featureState: "enabled" } })
    .mockResolvedValueOnce({ serverError: { code, message: "Account access refused" } })
    .mockResolvedValue({ serverError: { code: "SERVICE_UNAVAILABLE", message: "Metadata unavailable" } });
  mount({ children: <ApiMcpScreen />, path: "/settings/api-mcp" });
  await expect.element(page.getByRole("heading", { name: apiKeyFixture.name, exact: true })).toBeVisible();
  flushSync(invalidateClientReads);
  await expect.poll(() => host.textContent).toContain("Account access refused");
  expect(host.textContent).not.toContain(apiKeyFixture.name);
  flushSync(invalidateClientReads);
  await expect.poll(() => host.textContent).toContain("Metadata unavailable");
  expect(host.textContent).not.toContain(apiKeyFixture.name);
  expect(reads.createKey).not.toHaveBeenCalled();
});

test("an identity change clears an unacknowledged secret and committed metadata without refreshing its old list", async () => {
  mount({ children: <ApiMcpScreen />, path: "/settings/api-mcp" });
  await submitAccountKey();
  const copy = messages.Client.Settings.ApiKeys;
  await expect.element(page.getByRole("dialog", { name: copy.secretTitle, exact: true }).getByText(apiKeySecretFixture, { exact: true })).toBeVisible();
  expect(reads.keys).toHaveBeenCalledTimes(1);
  flushSync(() => useSessionStore.getState().setSession({ ...session, id: "replacement-session" }));
  expect(document.body.textContent).not.toContain(apiKeySecretFixture);
  expect(host.textContent).not.toContain(apiKeyFixture.name);
  await expect.poll(() => reads.keys.mock.calls.length).toBe(2);
  await expect.poll(() => host.textContent).toContain(copy.emptyTitle);
  expect(reads.createKey).toHaveBeenCalledTimes(1);
});

test.each(["session", "user", "workspace"])("a %s transition immediately isolates key metadata and late previous reads", async (boundary) => {
  const old = Promise.withResolvers<Awaited<ReturnType<AccountActions["getApiKeysAction"]>>>();
  const next = Promise.withResolvers<Awaited<ReturnType<AccountActions["getApiKeysAction"]>>>();
  reads.keys.mockResolvedValueOnce({ data: { apiKeys: [apiKeyFixture], featureState: "enabled" } })
    .mockReturnValueOnce(old.promise).mockReturnValueOnce(next.promise);
  mount({ children: <ApiMcpScreen />, path: "/settings/api-mcp" });
  await expect.element(page.getByRole("heading", { name: apiKeyFixture.name, exact: true })).toBeVisible();
  flushSync(invalidateClientReads);
  await expect.poll(() => reads.keys.mock.calls.length).toBe(2);
  flushSync(() => useSessionStore.getState().setSession({ ...session,
    id: boundary === "session" ? "next-session" : session.id,
    selectedTeam: boundary === "workspace" ? "next-workspace" : session.selectedTeam,
    user: boundary === "user" ? { ...session.user, id: "next-user" } : session.user,
  }));
  expect(host.textContent).not.toContain(apiKeyFixture.name);
  await expect.poll(() => reads.keys.mock.calls.length).toBe(3);
  old.resolve({ data: { apiKeys: [apiKeyFixture], featureState: "enabled" } });
  next.resolve({ data: { apiKeys: [], featureState: "enabled" } });
  await expect.poll(() => host.textContent).toContain(messages.Client.Settings.ApiKeys.emptyTitle);
  expect(host.textContent).not.toContain(apiKeyFixture.name);
  flushSync(() => useSessionStore.getState().clearSession());
  expect(host.textContent).not.toContain(messages.Client.Settings.ApiKeys.title);
});

async function submitAccountKey() {
  const copy = messages.Client.Settings.ApiKeys;
  await page.getByRole("button", { name: copy.createButton, exact: true }).click();
  const draft = page.getByRole("dialog", { name: copy.createDialogTitle, exact: true });
  await draft.getByRole("textbox", { name: copy.nameLabel, exact: true }).fill(apiKeyFixture.name);
  await draft.getByRole("checkbox").first().click();
  await draft.getByRole("button", { name: copy.createButton, exact: true }).click();
}

test("the shared billing redirect keeps Stripe return parameters before reading the selected workspace", async () => {
  reads.billing.mockResolvedValue({ data: {} });
  mount({ path: "/dashboard/billing?payment_intent=pi_fixture&redirect_status=succeeded", children: <Routes>
    <Route path="/dashboard/billing" element={<BillingScreen />} />
    <Route path="/dashboard/teams/:teamSlug/billing" element={<BillingScreen />} />
  </Routes> });
  await expect.poll(() => host.querySelector("[data-location]")?.textContent).toBe("/dashboard/teams/workspace/billing?payment_intent=pi_fixture&redirect_status=succeeded");
  await expect.poll(() => reads.billing.mock.calls.length).toBe(1);
  expect(reads.billing).toHaveBeenCalledWith({ teamId: "team" }, { signal: expect.any(AbortSignal) });
});

test("authoritative cookie expiry clears identity and unmounts private content", () => {
  vi.useFakeTimers();
  const now = Date.now();
  useSessionStore.getState().setSession({ ...session, expiresAt: now + 1000 });
  mount({ children: <><ProductSessionRuntime /><p>private-content</p></> });
  flushSync(() => vi.advanceTimersByTime(1001));
  expect(useSessionStore.getState().session).toBeNull();
  expect(useSessionStore.getState().sessionExit).toBeNull();
  expect(host.textContent).not.toContain("private-content");
});
