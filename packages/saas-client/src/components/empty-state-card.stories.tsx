/** @aiPurpose Show shared empty-state composition with real semantic icon and long caller content. */
import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, within } from "storybook/test";
import { SearchIcon } from "@xsaas/ui/assets/families/icons/actions.ts";
import { EmptyStateCard } from "./empty-state-card";

const meta = {
  title: "Shared components/Empty state",
  component: EmptyStateCard,
  args: {
    icon: SearchIcon,
    title: "No matching connections",
    description: "Try another search or remove a filter to see connections available to this workspace.",
  },
  decorators: [(Story) => <div className="mx-auto max-w-lg p-4"><Story /></div>],
  parameters: { docs: { description: { component: "Caller-owned empty-state copy with the production card and semantic icon. This component presents a state; it does not fetch data or implement a recovery action." } } },
} satisfies Meta<typeof EmptyStateCard>;

export default meta;
type Story = StoryObj<typeof meta>;

/** @aiPurpose Verify readable long content stays within the narrow host. @aiUsage Runs in both native viewport projects and dark theme. */
export const LongContent: Story = {
  globals: { theme: "dark" },
  args: {
    title: "No connections match the selected workspace and access filters",
    description: "Connections shared by another workspace will appear when you switch workspaces. Clear the access filter to include connections that are waiting for approval or temporarily unavailable.",
  },
  async play({ canvasElement, args }) {
    const canvas = within(canvasElement);
    await expect(canvas.getByText(args.title)).toBeVisible();
    await expect(canvas.getByText(args.description)).toBeVisible();
    await expect(canvasElement.scrollWidth).toBeLessThanOrEqual(canvasElement.ownerDocument.documentElement.clientWidth);
  },
};
