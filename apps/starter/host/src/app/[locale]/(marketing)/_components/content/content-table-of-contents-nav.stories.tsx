/** @aiPurpose Exercise heading navigation against real article targets and nested anchors. */
import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, userEvent, waitFor, within } from "storybook/test";
import { ContentTableOfContentsNav } from "./content-table-of-contents-nav";
import type { TableOfContentsNode } from "@xsaas/saas-server/modules/cms/rendering/index.ts";

const nodes: TableOfContentsNode[] = [{ id: "overview", text: "Overview", level: 2, children: [{ id: "access", text: "Access", level: 3, children: [] }] }, { id: "next-steps", text: "Next steps", level: 2, children: [] }];
const meta = {
  title: "Public site/Content/On this page",
  component: ContentTableOfContentsNav,
  args: { nodes, ariaLabel: "On this page" },
  parameters: { docs: { description: { component: "Production anchor navigation updates the active heading and URL hash, honoring reduced motion. Targets are actual headings in the same document. The preview restores its URL after each scenario; real route entry is covered by application tests." } } },
  beforeEach() {
    const href = window.location.href;
    return () => window.history.replaceState(null, "", href);
  },
  render: (args) => <div className="p-6"><ContentTableOfContentsNav {...args} /><article className="flex flex-col gap-8 py-8"><h2 id="overview">Overview</h2><p>Understand the published content.</p><h3 id="access">Access</h3><p>Read only public documents.</p><h2 id="next-steps">Next steps</h2></article></div>,
} satisfies Meta<typeof ContentTableOfContentsNav>;

export default meta;
type Story = StoryObj<typeof meta>;

export const NestedHeadings: Story = {
  async play({ canvasElement }) {
    const link = within(canvasElement).getByRole("link", { name: "Access" });
    await userEvent.click(link);
    await expect(window.location.hash).toBe("#access");
    await waitFor(() => expect(link).toHaveAttribute("data-active", "true"));
  },
};

export const ScrollRail: Story = { args: { scrollArea: true } };
export const NoHeadings: Story = { args: { nodes: [] } };
