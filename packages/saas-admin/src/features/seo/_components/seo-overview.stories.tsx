/** @aiPurpose Make complete, unavailable and unknown directory counts inspectable without HTTP requests. */
import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, fn, userEvent, within } from "storybook/test";
import { DEFAULT_LOCALE, isKnownLocale } from "@xsaas/app/config/i18n/config.ts";
import { clientAdminSeoMessages } from "@xsaas/app/generated/i18n/messages.ts";
import { getMessages } from "@xsaas/i18n/translator.ts";
import { SeoOverview } from "./seo-overview";
import { SeoCount, SeoDirectoryBasis, SeoPaging, SeoQueryError } from "./seo-common";
import { seoFixtureBasis, seoFixtureInventory } from "./seo-workspace.fixture.ts";
import { withSeoConsole } from "./seo-console.preview.tsx";

const meta = {
  title: "Admin/SEO/Directory basis",
  component: SeoOverview,
  decorators: [withSeoConsole],
  subcomponents: { SeoCount, SeoDirectoryBasis, SeoPaging, SeoQueryError },
  args: seoFixtureInventory,
  parameters: { docs: { description: { component: "Authorized directory counts and provenance are expectations from one read. Unknown totals remain unknown; these stories do not fetch HTTP/XML or imply search-engine indexing." } } },
} satisfies Meta<typeof SeoOverview>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Complete: Story = {};

export const SourceUnavailable: Story = {
  globals: { theme: "dark" },
  args: {
    basis: { ...seoFixtureBasis, completeness: "incomplete", sources: [{ sourceId: "scenario-docs", state: "failed", failureCode: "unavailable" }] },
    total: { state: "unknown", observed: 1, reason: "incomplete" },
    summary: { indexable: { state: "unknown", observed: 1, reason: "incomplete" }, inSitemap: { state: "unknown", observed: 0, reason: "incomplete" } },
  },
};

export const UnknownWindow: Story = {
  render: () => <SeoPaging page={1} pageSize={10} total={{ state: "unknown", observed: 10, reason: "incomplete" }} hasMore onChange={advancePage} />,
  async play({ canvasElement, globals }) {
    const t = await getMessages({ locale: isKnownLocale(globals.locale) ? globals.locale : DEFAULT_LOCALE, module: clientAdminSeoMessages });
    const canvas = within(canvasElement);
    await expect(canvas.getByRole("button", { name: t.previous() })).toBeDisabled();
    await userEvent.click(canvas.getByRole("button", { name: t.next() }));
    await expect(advancePage).toHaveBeenCalledWith(2);
  },
};

export const InvalidQuery: Story = {
  render: () => <SeoQueryError />,
  async play({ canvasElement }) {
    await expect(within(canvasElement).getByRole("link")).toHaveAttribute("href", expect.stringContaining("/admin/seo/pages"));
  },
};

const advancePage = fn();
