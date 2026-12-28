/** @aiPurpose Exercise the real fixed-team credential surface with explicit HTTP read states. */
import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, within } from "storybook/test";
import { DEFAULT_LOCALE, isKnownLocale } from "@xsaas/app/config/i18n/config.ts";
import { clientErrorsMessages, clientSettingsApiKeysMessages } from "@xsaas/app/generated/i18n/messages.ts";
import { getMessages } from "@xsaas/i18n/translator.ts";
import type { PublicApiKeySummary } from "@xsaas/saas-server/modules/api-keys/index.ts";
import { TeamApiKeysView } from "./team-api-keys";

const key = {
  id: "key-fixture", name: "Research reporting", keyPrefix: "fixture_", last4: "1234",
  scopes: ["members:read"], teamId: "team-fixture", createdAt: new Date("2026-01-01T00:00:00.000Z"),
  lastUsedAt: null, expiresAt: null,
} satisfies PublicApiKeySummary;

const meta = {
  title: "Workspace/Teams/Team credentials",
  component: TeamApiKeysView,
  args: { teamId: "team-fixture", teamName: "Research workspace", state: { isLoading: false, data: { apiKeys: [], featureState: "enabled" } } },
  decorators: [(Story) => <div className="p-4"><Story /></div>],
  loaders: [async ({ globals }) => {
    const locale = isKnownLocale(globals.locale) ? globals.locale : DEFAULT_LOCALE;
    const [keys, errors] = await Promise.all([getMessages({ locale, module: clientSettingsApiKeysMessages }), getMessages({ locale, module: clientErrorsMessages })]);
    return { keys, errors };
  }],
  parameters: { docs: { description: { component: "The same presenter consumes authorized HTTP metadata and feature admission. Scenes cover loading, empty, populated, disabled, unavailable and failed reads. Credential mutation dialogs retain their shared workflow coverage." } } },
} satisfies Meta<typeof TeamApiKeysView>;

export default meta;
type Story = StoryObj<typeof meta>;

export const EmptyTeam: Story = {
  async play({ canvasElement, loaded }) {
    await expect(await within(canvasElement).findByText(loaded.keys.emptyTitle())).toBeVisible();
    await expect(within(canvasElement).getByRole("button", { name: loaded.keys.createButton() })).toBeEnabled();
  },
};

export const ExistingKey: Story = {
  args: { state: { isLoading: false, data: { apiKeys: [key], featureState: "enabled" } } },
  async play({ canvasElement }) {
    await expect(await within(canvasElement).findByText(key.name)).toBeVisible();
  },
};

export const DisabledFeature: Story = {
  args: { state: { isLoading: false, data: { apiKeys: [], featureState: "disabled" } } },
  async play({ canvasElement, loaded }) {
    await expect(await within(canvasElement).findByText(loaded.keys.featureDisabled())).toBeVisible();
    await expect(within(canvasElement).getByRole("button", { name: loaded.keys.createButton() })).toBeDisabled();
  },
};

export const UnavailableFeature: Story = {
  args: { state: { isLoading: false, data: { apiKeys: [], featureState: "unavailable" } } },
  async play({ canvasElement, loaded }) {
    await expect(await within(canvasElement).findByText(loaded.keys.errorFeatureUnavailable())).toBeVisible();
    await expect(within(canvasElement).getByRole("button", { name: loaded.errors.retry() })).toBeEnabled();
  },
};

export const FailedRead: Story = {
  args: { state: { isLoading: false, error: "Fixture read failure" } },
  async play({ canvasElement, loaded }) {
    await expect(await within(canvasElement).findByText("Fixture read failure")).toBeVisible();
    await expect(within(canvasElement).getByRole("button", { name: loaded.errors.retry() })).toBeEnabled();
  },
};

export const Loading: Story = { args: { state: { isLoading: true } } };
