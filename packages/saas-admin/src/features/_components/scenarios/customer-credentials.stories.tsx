/** @aiPurpose Exercise shared customer key ledgers and OAuth grants with retained refusal and retry. */
import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, fn, userEvent, waitFor, within } from "storybook/test";
import { DEFAULT_LOCALE } from "@xsaas/app/config/i18n/config.ts";
import { clientAdminCustomerApiKeysMessages } from "@xsaas/app/generated/i18n/messages.ts";
import { getMessages } from "@xsaas/i18n/translator.ts";
import { AdminApiKeysLedger } from "../admin-api-keys-ledger";
import { RevokeCustomerApiKeyDialog } from "../api-keys/revoke-customer-api-key-dialog";
import { UserApiKeys } from "../users/user-api-keys";
import { UserConnectedApps } from "../users/user-connected-apps";
import { UserCredentialsSection } from "../users/user-credentials-section";
import { AdminTeamApiKeys } from "../teams/team-api-keys";
import { revokeCustomerApiKeyAction } from "./admin-actions.preview.ts";
import { adminScene } from "./admin-scene.preview.tsx";
import { sceneKey, sceneMembership, sceneTeamId, sceneUserId } from "./admin-data.fixture.ts";
import { browserActionClient } from "./admin-runtime.preview.ts";

const t = await getMessages({ locale: DEFAULT_LOCALE, module: clientAdminCustomerApiKeysMessages });
const meta = {
  title: "Admin/Credentials/Customer credentials",
  component: UserApiKeys,
  subcomponents: { AdminApiKeysLedger, RevokeCustomerApiKeyDialog, AdminTeamApiKeys, UserConnectedApps, UserCredentialsSection },
  decorators: [adminScene], globals: { locale: DEFAULT_LOCALE },
  args: { userId: sceneUserId, apiKeys: [sceneKey] },
  parameters: { docs: { description: { component: "Account and team consumers use the real ledger. Reason validation and refusal/retry run through the real hook, while generated Actions are isolated." } } },
} satisfies Meta<typeof UserApiKeys>;
export default meta;
type Story = StoryObj<typeof meta>;

export const AccountKeys: Story = {};
export const NoAccountKeys: Story = { args: { apiKeys: [] } };
export const TeamKeys: Story = { render: () => <AdminTeamApiKeys teamId={sceneTeamId} apiKeys={{ items: [{ ...sceneKey, ownerId: sceneUserId, ownerEmail: "operator@example.test" }], hasMore: true }} /> };
export const NoTeamKeys: Story = { render: () => <AdminTeamApiKeys teamId={sceneTeamId} apiKeys={{ items: [], hasMore: false }} /> };
export const SharedLedger: Story = {
  render: () => <AdminApiKeysLedger apiKeys={[sceneKey]} renderSubject={(key) => key.teamName} ownerIdOf={() => sceneUserId} scopeTeamIdOf={(key) => key.teamId} onRevoked={fn()} />,
};
export const ReasonAndRefusal: Story = {
  beforeEach() { revokeCustomerApiKeyAction.mockResolvedValue({ serverError: { code: "FORBIDDEN", message: t.revokeError() } }); },
  async play({ canvasElement }) {
    await userEvent.click(within(canvasElement).getByRole("button", { name: t.revoke() }));
    const dialog = await within(document.body).findByRole("dialog");
    await userEvent.click(within(dialog).getByRole("button", { name: t.revoke() }));
    await waitFor(() => expect(within(dialog).getByRole("textbox")).toHaveAttribute("aria-invalid", "true"));
    await expect(revokeCustomerApiKeyAction).not.toHaveBeenCalled();
    await userEvent.type(within(dialog).getByRole("textbox"), "Credential rotation review");
    await userEvent.click(within(dialog).getByRole("button", { name: t.revoke() }));
    await expect(await within(dialog).findByRole("status")).toHaveTextContent(t.revokeError());
    await expect(dialog).toBeVisible();
  },
};
export const RevokeWithReason: Story = {
  beforeEach() { revokeCustomerApiKeyAction.mockResolvedValue({ data: { success: true, userId: sceneUserId, teamId: sceneTeamId } }); },
  async play({ canvasElement }) {
    await userEvent.click(within(canvasElement).getByRole("button", { name: t.revoke() }));
    const dialog = await within(document.body).findByRole("dialog");
    await userEvent.type(within(dialog).getByRole("textbox"), "Credential rotation review");
    await userEvent.click(within(dialog).getByRole("button", { name: t.revoke() }));
    await waitFor(() => expect(revokeCustomerApiKeyAction).toHaveBeenCalledWith({ userId: sceneUserId, keyId: sceneKey.id, reason: "Credential rotation review" }));
    await waitFor(() => expect(within(document.body).queryByRole("dialog")).not.toBeInTheDocument());
    await expect(within(canvasElement).getByRole("alert")).toBeVisible();
  },
};
export const StandaloneConfirmation: Story = {
  render: () => <RevokeCustomerApiKeyDialog apiKey={{ id: sceneKey.id, name: sceneKey.name, userId: sceneUserId }} onCancel={fn()} onRevoked={fn()} />,
};
export const ConnectedApps: Story = { render: () => <UserConnectedApps userId={sceneUserId} apps={[{ grantId: "scene-grant", clientId: "scene-client", name: "Support client", logoUri: null, isVerified: false, scopes: ["teams:read"], grantedAt: null }]} /> };
export const NoConnectedApps: Story = { render: () => <UserConnectedApps userId={sceneUserId} apps={[]} /> };

export const OneCredentialSnapshot: Story = {
  beforeEach() { browserActionClient.getAdminUserCredentials.mockResolvedValue({ connectedApps: [], apiKeys: [sceneKey], teams: [sceneMembership] }); },
  render: () => <UserCredentialsSection userId={sceneUserId} />,
};
