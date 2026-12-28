/** @aiPurpose Demonstrate native metadata rows and confirmed revocation with recoverable failures. */
import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, mocked, userEvent, waitFor, within } from "storybook/test";
import { revokeApiKeyAction } from "@xsaas/app/generated/browser/api-keys.ts";
import { CredentialLedger } from "@xsaas/saas-client/features/api-access/credentials/credential-ledger.tsx";
import { DEFAULT_LOCALE, isKnownLocale } from "@xsaas/app/config/i18n/config.ts";
import { getMessages } from "@xsaas/i18n/translator.ts";
import { clientCommonMessages, clientSettingsApiKeysMessages } from "@xsaas/app/generated/i18n/messages.ts";
import { apiKeyFixture } from "@xsaas/saas-client/features/api-access/api-keys/api-key.fixture.ts";
import { ApiKeyRow } from "@xsaas/saas-client/features/api-access/api-keys/management/api-key-row.tsx";
import { RevokeApiKeyDialog } from "@xsaas/saas-client/features/api-access/api-keys/management/revoke-api-key-dialog.tsx";

const meta = {
  title: "Workspace/API access/Credential management",
  component: ApiKeyRow,
  subcomponents: { RevokeApiKeyDialog },
  args: { apiKey: apiKeyFixture, canChangeGrants: true },
  decorators: [(Story) => <CredentialLedger><Story /></CredentialLedger>],
  parameters: { docs: { description: { component: "Native Date metadata and masked key hints. Generated revocation is a controlled Action response. Feature-off disables scope edits while revocation remains available; real token invalidation requires integration evidence." } } },
  beforeEach() {
    mocked(revokeApiKeyAction).mockReset().mockResolvedValue({ data: { success: true } });
  },
} satisfies Meta<typeof ApiKeyRow>;
export default meta;
type Story = StoryObj<typeof meta>;

/** @aiPurpose Show never-used, non-expiring native key metadata. @aiUsage The real row composes scope editing and revocation. */
export const AccountKey: Story = {};

/** @aiPurpose Preserve revocation when new grants are disabled. @aiUsage Checks the user-visible recovery action independently of server admission. */
export const GrantsDisabled: Story = {
  args: { canChangeGrants: false },
  async play({ canvasElement, globals }) {
    const t = await getMessages({ locale: isKnownLocale(globals.locale) ? globals.locale : DEFAULT_LOCALE, module: clientSettingsApiKeysMessages });
    const canvas = within(canvasElement);
    await expect(canvas.getByRole("button", { name: t.editScopes() })).toBeDisabled();
    await expect(canvas.getByRole("button", { name: t.revoke() })).toBeEnabled();
  },
};

/** @aiPurpose Present used and expiring team metadata without changing the fixed audience. @aiUsage Long user-assigned names remain production row inputs. */
export const TeamKey: Story = {
  args: { apiKey: { ...apiKeyFixture, name: "Reporting automation with a deliberately long user-assigned name", teamId: "team-preview", lastUsedAt: new Date("2026-02-01T00:00:00.000Z"), expiresAt: new Date("2027-01-01T00:00:00.000Z") }, teamName: "Workspace preview" },
};

/** @aiPurpose Cancel without a mutation, retain a refusal and retry confirmed revocation. @aiUsage Keyboard dismissal restores focus; the named credential remains visible after failure. */
export const RetryRevocation: Story = {
  async beforeEach({ globals }) {
    const t = await getMessages({ locale: isKnownLocale(globals.locale) ? globals.locale : DEFAULT_LOCALE, module: clientSettingsApiKeysMessages });
    mocked(revokeApiKeyAction).mockResolvedValueOnce({ serverError: { code: "NOT_FOUND", message: t.toastRevokeError() } });
  },
  render: (args) => <li><RevokeApiKeyDialog apiKey={args.apiKey} /></li>,
  async play({ canvasElement, globals }) {
    const locale = isKnownLocale(globals.locale) ? globals.locale : DEFAULT_LOCALE;
    const [t, common] = await Promise.all([getMessages({ locale, module: clientSettingsApiKeysMessages }), getMessages({ locale, module: clientCommonMessages })]);
    const trigger = within(canvasElement).getByRole("button", { name: t.revoke() });
    const body = within(canvasElement.ownerDocument.body);
    trigger.focus();
    await userEvent.keyboard("{Enter}");
    const first = await body.findByRole("dialog", { name: t.revokeConfirmTitle() });
    await userEvent.click(within(first).getByRole("button", { name: common.cancel() }));
    await waitFor(() => expect(first).not.toBeInTheDocument());
    await waitFor(() => expect(trigger).toHaveFocus());
    await expect(revokeApiKeyAction).not.toHaveBeenCalled();
    await userEvent.keyboard("{Enter}");
    const reopened = await body.findByRole("dialog", { name: t.revokeConfirmTitle() });
    const dialog = within(reopened);
    await waitFor(() => expect(dialog.getByText(t.revokeNamedDescription({ name: apiKeyFixture.name }))).toBeVisible());
    await userEvent.click(dialog.getByRole("button", { name: t.revoke() }));
    await expect(await dialog.findByRole("alert")).toHaveTextContent(t.toastRevokeError());
    await userEvent.click(dialog.getByRole("button", { name: t.revoke() }));
    await waitFor(() => expect(reopened).not.toBeInTheDocument());
    await waitFor(() => expect(trigger).toHaveFocus());
    await expect(revokeApiKeyAction).toHaveBeenCalledTimes(2);
    await expect(revokeApiKeyAction).toHaveBeenLastCalledWith({ params: { keyId: apiKeyFixture.id } });
  },
};
