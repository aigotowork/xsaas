/** @aiPurpose Document localized breadcrumb navigation and responsive sidebar chrome. */
import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, within } from "storybook/test";
import { useMessages } from "@xsaas/i18n/client.ts";
import { clientSidebarMessages } from "@xsaas/app/generated/i18n/messages.ts";
import { SidebarProvider } from "@xsaas/ui/components/navigation/sidebar.tsx";
import { PageHeader } from "@xsaas/saas-client/features/dashboard/components/page-header.tsx";

const meta = {
  title: "Workspace/Shell/Page header",
  component: PageHeader,
  args: { items: [] },
  decorators: [(Story) => <SidebarProvider><Story /></SidebarProvider>],
  render: () => <LocalizedHeader />,
  parameters: { docs: { description: { component: "The native sidebar toggle remains visible on desktop and mobile. Localized breadcrumb links appear from the md breakpoint; the enclosing SidebarProvider owns responsive navigation." } } },
} satisfies Meta<typeof PageHeader>;

export default meta;
type Story = StoryObj<typeof meta>;

export const SettingsTrail: Story = {
  async play({ canvasElement, loaded }) {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole("button", { name: loaded.messages.Client.Sidebar.toggle })).toBeVisible();
    const links = canvas.queryAllByRole("link");
    if (window.matchMedia("(min-width: 48rem)").matches) {
      await expect(links).toHaveLength(2);
      await expect(links[0]).toHaveAttribute("href", expect.stringMatching(/\/dashboard$/));
      await expect(links[1]).toHaveAttribute("href", expect.stringMatching(/\/settings$/));
    } else {
      await expect(links).toHaveLength(0);
    }
  },
};

function LocalizedHeader() {
  const t = useMessages(clientSidebarMessages);
  return <PageHeader items={[{ href: "/dashboard", label: t.nav.dashboard() }, { href: "/settings", label: t.nav.settings() }]} />;
}
