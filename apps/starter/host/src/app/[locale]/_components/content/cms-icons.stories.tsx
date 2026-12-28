/** @aiPurpose Show uploaded currentColor icons, repeated SVG IDs and page/group fallbacks. */
import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect } from "storybook/test";
import type { CmsIconBody } from "@xsaas/saas-server/modules/cms/model/index.ts";
import { CmsIcon } from "@xsaas/ui/components/content/cms-icon.tsx";
import { CmsNavigationNodeIcon } from "@xsaas/ui/components/content/cms-navigation-node-icon.tsx";

const icon: CmsIconBody = {
  markup: '<svg viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg"><defs><linearGradient id="paint"><stop stop-color="currentColor"/><stop offset="1" stop-color="currentColor" stop-opacity="0.4"/></linearGradient></defs><path fill="url(#paint)" d="M3 3h18v18H3z"/></svg>',
};

const meta = {
  title: "Public site/Content/Navigation icons",
  component: CmsNavigationNodeIcon,
  subcomponents: { CmsIcon },
  args: { iconBody: null, nodeType: "page", iconColor: null, className: "size-6" },
  parameters: { docs: { description: { component: "The production icon ladder chooses sanitized uploaded SVG first, then the page/group fallback. Repeated uploaded SVGs must have independent gradient IDs. This fixture represents already sanitized storage; it does not test the upload sanitizer." } } },
  decorators: [(Story) => <div className="p-6"><Story /></div>],
} satisfies Meta<typeof CmsNavigationNodeIcon>;

export default meta;
type Story = StoryObj<typeof meta>;

export const PageFallback: Story = {};
export const GroupFallback: Story = { args: { nodeType: "group" } };
export const RepeatedUploadedIcon: Story = {
  render: () => <div className="flex gap-4 text-primary"><CmsIcon icon={icon} className="size-8" /><CmsNavigationNodeIcon iconBody={icon} nodeType="group" iconColor={null} className="size-8" /></div>,
  async play({ canvasElement }) {
    const gradients = [...canvasElement.querySelectorAll("linearGradient")];
    await expect(gradients).toHaveLength(2);
    await expect(gradients[0]?.id).not.toBe(gradients[1]?.id);
    for (const gradient of gradients) {
      await expect(gradient.closest("svg")?.querySelector("path")).toHaveAttribute("fill", `url(#${gradient.id})`);
    }
  },
};
