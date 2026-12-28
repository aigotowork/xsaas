/** @aiPurpose Exercise internal key creation, one-time reveal and grant revocation using native typed Action fixtures. */
import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, userEvent, waitFor, within } from "storybook/test";
import { DEFAULT_LOCALE } from "@xsaas/app/config/i18n/config.ts";
import { getMessages } from "@xsaas/i18n/translator.ts";
import { clientAdminOperationsApiMessages } from "@xsaas/app/generated/i18n/messages.ts";
import { AdminApiKeysPanel } from "./admin-api-keys-panel";
import { AdminOAuthGrantsCard } from "./admin-oauth-grants-card";
import { CreateAdminApiKeyDialog } from "./create-admin-api-key-dialog";
import { sceneKey } from "../scenarios/admin-data.fixture.ts";
import { adminScene, clipboardWrite, controlledClipboard } from "../scenarios/admin-scene.preview.tsx";
import { createAdminApiKeyAction, revokeAdminApiKeyAction, revokeAdminOAuthGrantAction } from "../scenarios/admin-actions.preview.ts";

const t = await getMessages({ locale: DEFAULT_LOCALE, module: clientAdminOperationsApiMessages });
const endpoints = { rest: "https://console.example.test/api/admin/v1", mcp: "https://console.example.test/mcp/admin" };
const scopeOptions = [{ name: "admin:read", description: "Read administrative resources" }];
const secret = "sk_scene_only_not_a_credential";
const meta = {
  title: "Admin/Credentials/Internal credentials",
  component: AdminApiKeysPanel,
  subcomponents: { AdminOAuthGrantsCard, CreateAdminApiKeyDialog },
  decorators: [adminScene], globals: { locale: DEFAULT_LOCALE },
  args: { scopeOptions, endpoints, scopeDescriptions: { "admin:read": scopeOptions[0].description }, featureState: "enabled", keys: [{ id: "internal-key", name: "Incident tooling", keyHint: "sk_scene…1234", scopes: ["admin:read"], createdAt: "2030-06-15", lastUsedAt: null, expiresAt: null }] },
  parameters: { docs: { description: { component: "Real forms, schemas, modal and feedback. Generated Actions return typed fixtures; no auth, key store or provider runs. The displayed secret is a nonfunctional example." } } },
} satisfies Meta<typeof AdminApiKeysPanel>;
export default meta;
type Story = StoryObj<typeof meta>;

export const ExistingKey: Story = {};
export const NoKeys: Story = { args: { keys: [] } };
export const FeatureDisabled: Story = {
  args: { featureState: "disabled", keys: [] }, globals: { theme: "dark" },
  async play({ canvasElement }) {
    await expect(within(canvasElement).getByRole("button", { name: t.createTrigger() })).toBeDisabled();
  },
};
export const FeatureUnavailable: Story = { args: { featureState: "unavailable", keys: [] } };
export const RevokeInternalKey: Story = {
  beforeEach() { revokeAdminApiKeyAction.mockResolvedValue({ data: { keyId: "internal-key" } }); },
  async play({ canvasElement }) {
    await userEvent.click(within(canvasElement).getByRole("button", { name: t.revoke() }));
    const dialog = await within(document.body).findByRole("dialog");
    await expect(dialog).toHaveTextContent(t.revokeDescription());
    await userEvent.click(within(dialog).getByRole("button", { name: t.revoke() }));
    await waitFor(() => expect(revokeAdminApiKeyAction).toHaveBeenCalledWith({ keyId: "internal-key" }));
    await waitFor(() => expect(within(document.body).queryByRole("dialog")).not.toBeInTheDocument());
  },
};
export const CreateRevealAndDiscard: Story = {
  beforeEach() {
    createAdminApiKeyAction.mockResolvedValue({ data: { secret, key: { ...sceneKey, scopes: ["admin:read"] } } });
    return controlledClipboard();
  },
  render: () => <CreateAdminApiKeyDialog scopeOptions={scopeOptions} endpoints={endpoints} />,
  async play({ canvasElement }) {
    const trigger = within(canvasElement).getByRole("button", { name: t.createTrigger() });
    await userEvent.click(trigger);
    const dialog = await within(document.body).findByRole("dialog");
    await userEvent.click(within(dialog).getByRole("button", { name: t.createKey() }));
    await waitFor(() => expect(within(dialog).getByRole("textbox", { name: t.name() })).toHaveAttribute("aria-invalid", "true"));
    await expect(createAdminApiKeyAction).not.toHaveBeenCalled();
    await userEvent.type(within(dialog).getByRole("textbox", { name: t.name() }), "Incident automation");
    await userEvent.click(within(dialog).getByRole("checkbox"));
    await userEvent.click(within(dialog).getByRole("button", { name: t.createKey() }));
    await expect(await within(dialog).findByText(secret)).toBeVisible();
    await userEvent.click(within(dialog).getByRole("button", { name: t.copyKey() }));
    await waitFor(() => expect(clipboardWrite).toHaveBeenCalledWith(secret));
    await userEvent.click(within(dialog).getByRole("button", { name: t.done() }));
    await waitFor(() => expect(within(document.body).queryByRole("dialog")).not.toBeInTheDocument());
    await userEvent.click(trigger);
    await expect(within(await within(document.body).findByRole("dialog")).queryByText(secret)).not.toBeInTheDocument();
  },
};
export const RevokeOAuthGrant: Story = {
  beforeEach() { revokeAdminOAuthGrantAction.mockResolvedValue({ data: { grantId: "admin-grant" } }); },
  render: () => <AdminOAuthGrantsCard grants={[{ grantId: "admin-grant", name: "Incident client", clientId: "scene-client", isVerified: false, scopes: ["admin:read"], grantedAt: null }]} scopeDescriptions={{ "admin:read": scopeOptions[0].description }} />,
  async play({ canvasElement }) {
    await userEvent.click(within(canvasElement).getByRole("button", { name: t.revoke() }));
    const dialog = await within(document.body).findByRole("dialog");
    await userEvent.click(within(dialog).getByRole("button", { name: t.revoke() }));
    await waitFor(() => expect(revokeAdminOAuthGrantAction).toHaveBeenCalledWith({ grantId: "admin-grant" }));
  },
};
export const NoOAuthGrants: Story = { render: () => <AdminOAuthGrantsCard grants={[]} scopeDescriptions={{}} /> };
