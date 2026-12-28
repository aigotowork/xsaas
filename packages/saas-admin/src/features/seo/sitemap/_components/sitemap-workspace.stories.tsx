/** @aiPurpose Compare expected sitemap entries with explicit, incomplete XML observation. */
import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, mocked, userEvent, within } from "storybook/test";
import { checkAdminSeoSitemapAction } from "@xsaas/app/generated/browser/content.ts";
import { DEFAULT_LOCALE, isKnownLocale } from "@xsaas/app/config/i18n/config.ts";
import { clientAdminSeoChecksMessages } from "@xsaas/app/generated/i18n/messages.ts";
import { getMessages } from "@xsaas/i18n/translator.ts";
import { withSeoConsole } from "../../_components/seo-console.preview.tsx";
import { seoFixtureBasis, seoFixtureInventory, seoFixtureSitemap } from "../../_components/seo-workspace.fixture.ts";
import { SeoSitemapWorkspace } from "./sitemap-workspace";

const meta = {
  title: "Admin/SEO/Sitemap workspace",
  component: SeoSitemapWorkspace,
  decorators: [withSeoConsole],
  args: { basis: seoFixtureBasis.collectedAt, completeness: "complete", count: 1, sitemapUrl: seoFixtureSitemap.requestUrl, entries: seoFixtureInventory.rows.map((row) => ({ candidate: row.page.candidate, canonical: row.seo.canonical })) },
  parameters: { docs: { description: { component: "Expected core entries do not prove actual XML or official indexing. The explicit check returns a bounded incomplete observation from a typed Action mock; no external request runs." } } },
  beforeEach() {
    mocked(checkAdminSeoSitemapAction).mockReset().mockResolvedValue({ data: seoFixtureSitemap });
  },
} satisfies Meta<typeof SeoSitemapWorkspace>;

export default meta;
type Story = StoryObj<typeof meta>;

export const ExplicitObservation: Story = {
  async play({ canvasElement, globals }) {
    const t = await getMessages({ locale: isKnownLocale(globals.locale) ? globals.locale : DEFAULT_LOCALE, module: clientAdminSeoChecksMessages });
    const canvas = within(canvasElement);
    await expect(checkAdminSeoSitemapAction).not.toHaveBeenCalled();
    await userEvent.click(canvas.getByRole("button", { name: t.checkXml() }));
    await expect(checkAdminSeoSitemapAction).toHaveBeenCalledWith({});
    await expect(await canvas.findByText(seoFixtureSitemap.failure!)).toBeVisible();
  },
};

export const IncompleteExpectation: Story = {
  globals: { theme: "dark" },
  args: { completeness: "incomplete", count: 5, entries: [] },
};
