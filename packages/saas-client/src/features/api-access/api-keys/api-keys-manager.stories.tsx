/** @aiPurpose Demonstrate account/team key inventory, service availability, capacity and REST quickstart copying. */
import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, spyOn, userEvent, within } from "storybook/test";
import { MAX_API_KEYS_PER_USER, SITE_URL, API_V1_BASE_PATH } from "@xsaas/app/config/constants.ts";
import { API_KEY_PLACEHOLDER } from "@xsaas/app/config/constants/agent-clients.ts";
import { DEFAULT_LOCALE, isKnownLocale } from "@xsaas/app/config/i18n/config.ts";
import { getMessages } from "@xsaas/i18n/translator.ts";
import { clientRestApiMessages, clientSettingsApiKeysMessages } from "@xsaas/app/generated/i18n/messages.ts";
import { apiKeyFixture } from "@xsaas/saas-client/features/api-access/api-keys/api-key.fixture.ts";
import { ApiKeysManager } from "@xsaas/saas-client/features/api-access/api-keys/api-keys-manager.tsx";
import { RestApiQuickstart } from "@xsaas/saas-client/features/api-access/api-keys/rest-api-quickstart.tsx";

const meta = {
  title: "Workspace/API access/Credential inventory",
  component: ApiKeysManager,
  subcomponents: { RestApiQuickstart },
  args: { apiKeys: [], featureState: "enabled" },
  parameters: { docs: { description: { component: "Real server-projected availability and metadata props. Empty/capacity states and recovery controls are independent from the mocked Action transport. The quickstart uses the configured origin and placeholder; it never executes a request." } } },
} satisfies Meta<typeof ApiKeysManager>;
export default meta;
type Story = StoryObj<typeof meta>;

/** @aiPurpose Explain the first-key path before any credential exists. @aiUsage Creation remains enabled from the supplied feature state. */
export const Empty: Story = {};

/** @aiPurpose Show an existing account credential in its real inventory. @aiUsage Metadata is deterministic and contains no recoverable secret. */
export const AccountInventory: Story = { args: { apiKeys: [apiKeyFixture] } };

/** @aiPurpose Constrain all key UI to a fixed team audience. @aiUsage Native scope projections remain responsible for usable grants. */
export const TeamInventory: Story = { args: { apiKeys: [{ ...apiKeyFixture, teamId: "team-preview" }], teamId: "team-preview", teamName: "Workspace preview" } };

/** @aiPurpose Keep revocation available while the feature is disabled. @aiUsage Creation and scope editing remain visibly disabled. */
export const FeatureDisabled: Story = {
  args: { apiKeys: [apiKeyFixture], featureState: "disabled" },
  async play({ canvasElement, globals }) {
    const t = await getMessages({ locale: isKnownLocale(globals.locale) ? globals.locale : DEFAULT_LOCALE, module: clientSettingsApiKeysMessages });
    const canvas = within(canvasElement);
    await expect(canvas.getByRole("button", { name: t.createButton() })).toBeDisabled();
    await expect(canvas.getByRole("button", { name: t.editScopes() })).toBeDisabled();
    await expect(canvas.getByRole("button", { name: t.revoke() })).toBeEnabled();
  },
};

/** @aiPurpose Distinguish failed feature reads from deliberate disablement. @aiUsage The real retry button uses Storybook's framework router mock. */
export const FeatureUnavailable: Story = { ...FeatureDisabled, args: { apiKeys: [apiKeyFixture], featureState: "unavailable" } };

/** @aiPurpose Explain account capacity using the configured native cap. @aiUsage The fixture population follows the fork's limit rather than a hard-coded row count. */
export const AtCapacity: Story = {
  args: { apiKeys: Array.from({ length: MAX_API_KEYS_PER_USER }, (_, index) => ({ ...apiKeyFixture, id: `preview-key-${index}`, name: `${apiKeyFixture.name} ${index + 1}` })) },
  async play({ canvasElement, globals }) {
    const t = await getMessages({ locale: isKnownLocale(globals.locale) ? globals.locale : DEFAULT_LOCALE, module: clientSettingsApiKeysMessages });
    const canvas = within(canvasElement);
    await expect(canvas.getByRole("button", { name: t.createButton() })).toBeDisabled();
    await expect(canvas.getByText(t.capacityReached({ max: MAX_API_KEYS_PER_USER }))).toBeVisible();
  },
};

/** @aiPurpose Copy the credential introspection request without exposing a real key. @aiUsage Clipboard writes are controlled and no REST request is sent. */
export const RestQuickstart: Story = {
  render: () => <RestApiQuickstart />,
  beforeEach() {
    const clipboard = spyOn(navigator.clipboard, "writeText").mockResolvedValue(undefined);
    return () => clipboard.mockRestore();
  },
  async play({ canvasElement, globals }) {
    const t = await getMessages({ locale: isKnownLocale(globals.locale) ? globals.locale : DEFAULT_LOCALE, module: clientRestApiMessages });
    const canvas = within(canvasElement);
    await expect(canvas.getByText(t.placeholderNote({ placeholder: API_KEY_PLACEHOLDER }))).toBeVisible();
    const buttons = canvas.getAllByRole("button", { name: t.copySnippet() });
    await userEvent.click(buttons[1]);
    await expect(navigator.clipboard.writeText).toHaveBeenCalledWith(expect.stringContaining(`curl ${SITE_URL}${API_V1_BASE_PATH}/credential`));
    await expect(navigator.clipboard.writeText).toHaveBeenCalledWith(expect.stringContaining(`Bearer ${API_KEY_PLACEHOLDER}`));
    buttons[1].focus();
    await userEvent.tab({ shift: true });
    await expect(canvas.getByRole("region", { name: t.title() })).toHaveFocus();
  },
};
