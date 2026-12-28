/** @aiPurpose Exercise safe identity facts, independent failures, session revocation and diagnostic disclosure. */
import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, userEvent, waitFor, within } from "storybook/test";
import { DEFAULT_LOCALE } from "@xsaas/app/config/i18n/config.ts";
import { getMessages } from "@xsaas/i18n/translator.ts";
import { clientAdminUserDetailMessages } from "@xsaas/app/generated/i18n/messages.ts";
import { UserBrowserSessions } from "./user-browser-sessions";
import { UserIdentitySection } from "./user-identity-section";
import { UserIdentityEvidence } from "./user-identity-evidence";
import { UserAuthenticationMethods } from "./user-authentication-methods";
import { UserOverview } from "../user-overview";
import { UserOverviewLayout } from "../layouts/user-overview-layout";
import { adminScene } from "../../scenarios/admin-scene.preview.tsx";
import { sceneDiagnostics, sceneSessions, sceneUser } from "../../scenarios/admin-data.fixture.ts";
import { listAdminUserSessionsAction, revokeAdminUserSessionAction } from "../../scenarios/admin-actions.preview.ts";
import { browserActionClient } from "../../scenarios/admin-runtime.preview.ts";

const t = await getMessages({ locale: DEFAULT_LOCALE, module: clientAdminUserDetailMessages });
const meta = {
  title: "Admin/Identity/Native identity",
  component: UserBrowserSessions,
  subcomponents: { UserIdentitySection, UserIdentityEvidence, UserAuthenticationMethods, UserOverview, UserOverviewLayout },
  decorators: [adminScene], globals: { locale: DEFAULT_LOCALE },
  args: { userId: sceneUser.id, initialPage: sceneSessions },
  parameters: { docs: { description: { component: "Real account/session/diagnostic components consume safe native projections. Action and application read boundaries are typed fixtures. These scenes cannot prove live admin admission, D1 persistence or provider availability." } } },
} satisfies Meta<typeof UserBrowserSessions>;
export default meta;
type Story = StoryObj<typeof meta>;

export const SessionSnapshot: Story = {};
export const NoSessions: Story = { args: { initialPage: { ...sceneSessions, items: [] } } };
export const SessionReadFailed: Story = { args: { initialPage: null } };
export const SessionRevokeRefused: Story = {
  beforeEach() { revokeAdminUserSessionAction.mockResolvedValue({ serverError: { code: "FORBIDDEN", message: t.authSessionFailed() } }); },
  async play({ canvasElement }) {
    await userEvent.click(within(canvasElement).getByRole("button", { name: t.revoke() }));
    const dialog = await within(document.body).findByRole("dialog");
    await userEvent.click(within(dialog).getByRole("button", { name: t.revoke() }));
    await expect(await within(dialog).findByRole("alert")).toHaveTextContent(t.authSessionFailed());
    await waitFor(() => expect(dialog).toBeVisible());
  },
};
export const SessionRevokeAndRefresh: Story = {
  beforeEach() {
    revokeAdminUserSessionAction.mockResolvedValue({ data: { revoked: true } });
    listAdminUserSessionsAction.mockResolvedValue({ data: { ...sceneSessions, items: [] } });
  },
  async play({ canvasElement }) {
    await userEvent.click(within(canvasElement).getByRole("button", { name: t.revoke() }));
    const dialog = await within(document.body).findByRole("dialog");
    await userEvent.click(within(dialog).getByRole("button", { name: t.revoke() }));
    await waitFor(() => expect(revokeAdminUserSessionAction).toHaveBeenCalledWith({ userId: sceneUser.id, sessionId: sceneSessions.items[0].id }));
    await waitFor(() => expect(within(document.body).queryByRole("dialog")).not.toBeInTheDocument());
    await expect(await within(canvasElement).findByText(t.authSessionsEmpty())).toBeVisible();
  },
};
export const DiagnosticSources: Story = {
  render: () => <UserIdentityEvidence diagnostics={sceneDiagnostics} />,
  async play({ canvasElement }) {
    const canvas = within(canvasElement);
    const disclosure = canvas.getByRole("button", { name: t.authDiagnosticsTitle() });
    await expect(disclosure).toHaveAttribute("aria-expanded", "false");
    await userEvent.click(disclosure);
    await expect(disclosure).toHaveAttribute("aria-expanded", "true");
    await waitFor(() => expect(canvas.getByText(t.authEvidenceLimits())).toBeVisible());
    await expect(canvas.getByText(t.authEmailLimits())).toBeVisible();
    await expect(canvas.getAllByRole("table")).toHaveLength(2);
  },
};
export const NoDiagnosticEvidence: Story = { render: () => <UserIdentityEvidence diagnostics={{ ...sceneDiagnostics, events: [], emails: [], eventsTruncated: false }} /> };
export const DiagnosticsFailed: Story = {
  render: () => <UserIdentityEvidence diagnostics={null} />,
  async play({ canvasElement }) {
    const disclosure = within(canvasElement).getByRole("button", { name: t.authDiagnosticsTitle() });
    await expect(disclosure).toHaveAttribute("aria-expanded", "false");
    await userEvent.click(disclosure);
    await expect(disclosure).toHaveAttribute("aria-expanded", "true");
    await expect(await within(canvasElement).findByRole("alert")).toHaveTextContent(t.authReadFailed());
  },
};
export const AccountOverview: Story = {
  beforeEach() {
    browserActionClient.getAdminUserAuthenticationMethods.mockResolvedValue([{ id: "password", kind: "password", name: null, providerType: null, count: 1, available: true }, { id: "retired-oidc", kind: "provider", name: "Retired company login", providerType: "oidc", count: 1, available: false }, { id: "passkey", kind: "passkey", name: null, providerType: null, count: 1, available: true }]);
  },
  render: () => <UserOverview user={sceneUser} />,
};
export const UnverifiedAccount: Story = {
  beforeEach() { browserActionClient.getAdminUserAuthenticationMethods.mockResolvedValue([]); },
  render: () => <UserOverview user={{ ...sceneUser, email: null, emailVerified: false, emailVerifiedAt: null, passkeys: [], signUpIpAddress: null }} />,
  globals: { theme: "dark", locale: "zh" },
};
export const AuthenticationReadFailed: Story = {
  beforeEach() { browserActionClient.getAdminUserAuthenticationMethods.mockRejectedValue(new Error("Fixture read failure")); },
  render: () => <UserAuthenticationMethods userId={sceneUser.id} passkeyCount={0} />,
};

export const IndependentDiagnosticFailure: Story = {
  beforeEach() {
    browserActionClient.listAdminUserSessions.mockResolvedValue(sceneSessions);
    browserActionClient.getAdminUserIdentityDiagnostics.mockRejectedValue(new Error("Fixture diagnostic read failure"));
  },
  render: () => <UserIdentitySection userId={sceneUser.id} email={sceneUser.email} />,
};
export const IndependentSessionFailure: Story = {
  beforeEach() {
    browserActionClient.listAdminUserSessions.mockRejectedValue(new Error("Fixture session read failure"));
    browserActionClient.getAdminUserIdentityDiagnostics.mockResolvedValue(sceneDiagnostics);
  },
  render: () => <UserIdentitySection userId={sceneUser.id} email={sceneUser.email} />,
};
