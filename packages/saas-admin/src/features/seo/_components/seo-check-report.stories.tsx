/** @aiPurpose Keep partial HTTP evidence and incomplete XML visibly distinct from successful expectations. */
import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, userEvent, waitFor, within } from "storybook/test";
import { DEFAULT_LOCALE, isKnownLocale } from "@xsaas/app/config/i18n/config.ts";
import { clientAdminSeoChecksMessages } from "@xsaas/app/generated/i18n/messages.ts";
import { getMessages } from "@xsaas/i18n/translator.ts";
import { SeoCheckReportView, SeoSitemapObservationView } from "./seo-check-report";
import { seoFixtureReport, seoFixtureSitemap } from "./seo-workspace.fixture.ts";
import { withSeoConsole } from "./seo-console.preview.tsx";

const meta = {
  title: "Admin/SEO/Retained observations",
  component: SeoCheckReportView,
  decorators: [withSeoConsole],
  subcomponents: { SeoSitemapObservationView },
  args: { report: seoFixtureReport },
  parameters: { docs: { description: { component: "Fixed historical evidence is intentionally expired and incomplete. Unknown or omitted observations never prove a missing page. Downloads serialize caller-owned evidence; no HTTP request runs in these scenarios." } } },
} satisfies Meta<typeof SeoCheckReportView>;

export default meta;
type Story = StoryObj<typeof meta>;

export const PartialHttp: Story = {
  async play({ canvasElement, globals }) {
    const t = await getMessages({ locale: isKnownLocale(globals.locale) ? globals.locale : DEFAULT_LOCALE, module: clientAdminSeoChecksMessages });
    const canvas = within(canvasElement);
    await expect(canvas.getByText(seoFixtureReport.reportId)).toBeVisible();
    await expect(canvas.getByRole("link")).toHaveAttribute("target", "_blank");
    await expect(canvas.getByText("html.body_incomplete")).toBeVisible();
    const level = canvas.getByRole("combobox", { name: t.levelFilter() });
    await userEvent.click(level);
    const option = await within(canvasElement.ownerDocument.body).findByRole("option", { name: t.format("levels.error") });
    await userEvent.click(option);
    await waitFor(() => expect(level).toHaveAttribute("aria-expanded", "false"));
    await waitFor(() => expect(option).not.toBeVisible());
    await waitFor(() => expect(canvas.queryByText("html.body_incomplete")).not.toBeInTheDocument());
  },
};

export const IncompleteXml: Story = {
  globals: { theme: "dark" },
  render: () => <SeoSitemapObservationView observation={seoFixtureSitemap} />,
  async play({ canvasElement, globals }) {
    const t = await getMessages({ locale: isKnownLocale(globals.locale) ? globals.locale : DEFAULT_LOCALE, module: clientAdminSeoChecksMessages });
    const canvas = within(canvasElement);
    await expect(canvas.getByText(seoFixtureSitemap.failure!)).toBeVisible();
    await expect(canvas.getByRole("columnheader", { name: t.xmlUrl() })).toBeVisible();
    await expect(canvas.getByRole("columnheader", { name: t.xmlTitle() })).toBeInTheDocument();
    await expect(canvas.getByText(t.noXmlEvidence())).toBeVisible();
  },
};
