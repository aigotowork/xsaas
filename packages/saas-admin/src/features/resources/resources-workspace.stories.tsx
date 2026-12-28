/** @aiPurpose Exercise resource discovery and local technical disclosure without external requests. */
import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { NuqsTestingAdapter } from "nuqs/adapters/testing";
import { expect, userEvent, waitFor, within } from "storybook/test";
import { DEFAULT_LOCALE, isKnownLocale, LOCALES } from "@xsaas/app/config/i18n/config.ts";
import { clientAdminResourcesMessages } from "@xsaas/app/generated/i18n/messages.ts";
import { getMessages } from "@xsaas/i18n/translator.ts";
import type { ExternalResource } from "@xsaas/saas-server/modules/external-resources/index.ts";
import { adminScene } from "../_components/scenarios/admin-scene.preview.tsx";
import { ResourcesWorkspace } from "./resources-workspace";

const resources = [
  {
    id: "fixture-database", kind: "d1", provider: "cloudflare", category: "infrastructure",
    areas: ["database"], configurationKeys: ["CLOUDFLARE_ACCOUNT_ID"], bindings: ["fixture_database_binding"],
    target: { name: "Fixture operational database", accountId: null, mode: null },
    actions: [],
  },
  {
    id: "fixture-identity", kind: "googleOAuth", provider: "google", category: "identity",
    areas: ["auth"], configurationKeys: ["GOOGLE_CLOUD_PROJECT_ID"], bindings: [],
    target: { name: "Fixture identity project", accountId: null, mode: null },
    actions: [],
  },
] satisfies ExternalResource[];

const meta = {
  title: "Admin/Resources/Directory",
  component: ResourcesWorkspace,
  args: { resources },
  decorators: [adminScene],
  render: (args) => <NuqsTestingAdapter hasMemory><ResourcesWorkspace {...args} /></NuqsTestingAdapter>,
  parameters: { docs: { description: { component: "Uses safe resource DTOs and the native in-memory query adapter. Searching and technical disclosure use the production workspace; no provider links or database requests run." } } },
} satisfies Meta<typeof ResourcesWorkspace>;

export default meta;
type Story = StoryObj<typeof meta>;

export const SearchAndDisclose: Story = {
  async play({ canvasElement, globals }) {
    const t = await getMessages({ locale: isKnownLocale(globals.locale) ? globals.locale : DEFAULT_LOCALE, module: clientAdminResourcesMessages });
    const canvas = within(canvasElement);
    await expect(canvas.getAllByRole("article")).toHaveLength(resources.length);
    const search = canvas.getByRole("textbox", { name: t.filters.search() });
    await userEvent.type(search, resources[0].bindings[0]);
    await waitFor(() => expect(canvas.getAllByRole("article")).toHaveLength(1));
    const summary = canvas.getByText(t.technicalDetails());
    await userEvent.click(summary);
    await waitFor(() => expect(summary.closest("details")).toHaveAttribute("open"));
    await expect(canvas.getByText(resources[0].bindings[0])).toBeVisible();
    await expect(canvas.getByRole("link", { name: t.openConfiguration() })).toHaveAttribute("href", expect.stringContaining("section=infrastructure"));
    await userEvent.clear(search);
    await userEvent.type(search, "no-matching-fixture-resource");
    await expect(await canvas.findByText(t.empty())).toBeVisible();
    await userEvent.click(canvas.getAllByRole("button", { name: t.filters.reset() })[0]);
    await waitFor(() => expect(canvas.getAllByRole("article")).toHaveLength(resources.length));
    const filters = canvas.getByRole("search", { name: t.filters.label() });
    await expect(filters.scrollWidth).toBeLessThanOrEqual(filters.clientWidth);
  },
};

export const DarkTranslatedDirectory: Story = {
  globals: { theme: "dark", locale: LOCALES.at(-1) },
};

export const EmptyDirectory: Story = {
  args: { resources: [] },
  async play({ canvasElement, globals }) {
    const t = await getMessages({ locale: isKnownLocale(globals.locale) ? globals.locale : DEFAULT_LOCALE, module: clientAdminResourcesMessages });
    const canvas = within(canvasElement);
    await expect(canvas.getByText(t.empty())).toBeVisible();
    await expect(canvas.queryByRole("article")).not.toBeInTheDocument();
  },
};
