/** @aiPurpose Document the undated template baseline without inventing releases or operational claims. */
import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, within } from "storybook/test";
import { DEFAULT_LOCALE } from "@xsaas/app/config/i18n/config.ts";
import { UpdateTimeline } from "./update-timeline";

const meta = {
  title: "Public site/Changelog/Template baseline",
  component: UpdateTimeline,
  args: { locale: DEFAULT_LOCALE },
  parameters: { docs: { description: { component: "Real translated baseline capabilities link to existing guides and pricing. It deliberately contains no fabricated release date or live service health. The async component reads catalogs only." } } },
  decorators: [(Story) => <div className="mx-auto max-w-5xl p-6"><Story /></div>],
} satisfies Meta<typeof UpdateTimeline>;

export default meta;
type Story = StoryObj<typeof meta>;
export const Baseline: Story = {
  async play({ canvasElement }) {
    const canvas = within(canvasElement);
    await expect(await canvas.findByRole("region")).toHaveAccessibleName();
    await expect(canvas.getAllByRole("link")).toHaveLength(4);
    await expect(canvasElement.querySelector("time")).toBeNull();
  },
};
export const SpanishDark: Story = { globals: { locale: "es", theme: "dark" }, args: { locale: "es" } };
