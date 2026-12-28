/** @aiPurpose Render the real translated guide frame with matching sections and table of contents. */
import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, within } from "storybook/test";
import { DEFAULT_LOCALE } from "@xsaas/app/config/i18n/config.ts";
import { DocsProsePage } from "./docs-prose-section";
import { DocsOnThisPageNav } from "./docs-on-this-page-nav";

const meta = {
  title: "Public site/Docs/Guide frame",
  component: DocsProsePage,
  subcomponents: { DocsOnThisPageNav },
  args: { title: "Reading public documents", description: "A guide with a shared heading and navigation model.", pathname: "/docs/reading", locale: DEFAULT_LOCALE, sections: [{ id: "guide-overview", title: "Overview", body: "Start with the published documentation." }, { id: "guide-access", title: "Access", body: "Choose a credential for the required capabilities." }] },
  parameters: { docs: { description: { component: "The real async guide frame derives its sections, TOC and JSON-LD from one input. Explicit locale translation and graph construction use no database. Desktop has a TOC rail; the same article remains readable at narrow widths. Routing and crawler output are verified outside Storybook." } } },
} satisfies Meta<typeof DocsProsePage>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Guide: Story = {
  async play({ canvasElement, args }) {
    const canvas = within(canvasElement);
    await expect(await canvas.findByRole("heading", { name: args.title })).toBeVisible();
    for (const section of args.sections) {
      await expect(canvas.getByRole("heading", { name: section.title })).toHaveAttribute("id", section.id);
    }
  },
};
export const WithoutSections: Story = { args: { sections: [] } };
export const ChineseDark: Story = { globals: { locale: "zh", theme: "dark" }, args: { locale: "zh" } };
