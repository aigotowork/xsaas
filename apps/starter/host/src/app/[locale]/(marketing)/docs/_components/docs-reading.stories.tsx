/** @aiPurpose Document real docs links, navigation trees and mobile disclosure without content reads. */
import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, fn, userEvent, waitFor, within } from "storybook/test";
import type { DocsNavigationNode } from "@xsaas/saas-server/modules/content/docs/index.ts";
import { DEFAULT_LOCALE } from "@xsaas/app/config/i18n/config.ts";
import { DocsCrossLinks } from "./docs-cross-links";
import { DocsLinkCard, DocsLinkCardGrid } from "./docs-link-card";
import { DocsRouteLinks } from "./docs-guide-links";
import { DocsSidebar } from "./docs-sidebar";
import { MobileDocsNav } from "./mobile-docs-nav";
import { DocsNavigationChromeFallback, DocsNavigationFrame } from "./docs-navigation-frame";

const nodes: DocsNavigationNode[] = [{
  id: "guides", title: "Guides", resolvedPath: null, nodeType: "group",
  children: [{ id: "setup", title: "Set up a workspace", resolvedPath: "/docs/setup", nodeType: "page", children: [] },
    { id: "long", title: "Manage translated content with a deliberately long navigation title", resolvedPath: "/docs/content", nodeType: "page", children: [] }],
}];

const meta = {
  title: "Public site/Docs/Reading navigation",
  component: DocsSidebar,
  subcomponents: { DocsNavigationChromeFallback, DocsNavigationFrame, DocsLinkCard, DocsLinkCardGrid, DocsCrossLinks, DocsRouteLinks, MobileDocsNav },
  args: { nodes, iconBodyByKey: {}, onNavigate: fn() },
  parameters: { nextjs: { navigation: { pathname: "/docs/setup" } }, docs: { description: { component: "Real docs presentation receives a native navigation tree: groups, pages and long titles. Machine endpoints remain unlocalized. Mobile drawer scenarios retain the open portal for a11y and separately exercise Escape/focus restoration. Content loading and redirects are application concerns." } } },
  decorators: [(Story) => <div className="mx-auto max-w-4xl p-6"><Story /></div>],
} satisfies Meta<typeof DocsSidebar>;

export default meta;
type Story = StoryObj<typeof meta>;

export const NestedTree: Story = {
  async play({ canvasElement }) {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole("link", { name: "Set up a workspace" })).toHaveAttribute("data-active", "true");
    await expect(canvas.getAllByRole("link")).toHaveLength(2);
  },
};

export const EmptyTree: Story = { args: { nodes: [] } };

export const ReadyChrome: Story = {
  render: () => <div className="grid lg:grid-cols-2"><DocsNavigationFrame navigation={{ nodes, iconBodyByKey: {}, state: "ready" }} heading="Documentation" errorLabel="Documentation unavailable" /><article className="p-6"><h1>Reading a document</h1></article></div>,
};

export const UnavailableChrome: Story = {
  render: () => <div className="grid lg:grid-cols-2"><DocsNavigationFrame navigation={{ nodes: [], iconBodyByKey: {}, state: "unavailable" }} heading="Documentation" errorLabel="Documentation unavailable" /><article className="p-6"><h1>Reading a document</h1></article></div>,
};

export const LoadingChrome: Story = {
  render: () => <div className="grid lg:grid-cols-2"><DocsNavigationChromeFallback /><article className="p-6"><h1>Reading a document</h1></article></div>,
};

export const SectionAndAdjacentCards: Story = {
  render: () => <DocsLinkCardGrid count={2}><DocsLinkCard href="/docs/setup" title="Set up a workspace" description="Start with a guide." label="Previous" /><DocsLinkCard href="/docs/content" title="Manage translated content" description="Read the next article." label="Next" nodeType="group" footnote="Two guides" /></DocsLinkCardGrid>,
};

export const ReferenceAndMachineLinks: Story = {
  globals: { locale: "es" },
  render: () => <div className="flex flex-col gap-6"><DocsCrossLinks links={[{ href: "/docs/api", label: "API reference" }, { href: "/api/v1/openapi.json", label: "OpenAPI", isLocalized: false }]} /><DocsRouteLinks /></div>,
  async play({ canvasElement }) {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole("link", { name: "OpenAPI" })).toHaveAttribute("href", "/api/v1/openapi.json");
    for (const link of canvas.getAllByRole("link")) {
      const href = link.getAttribute("href");
      if (href?.includes("llms.txt")) {
        await expect(href).toBe("/llms.txt");
      }
    }
  },
};

export const MobileOpen: Story = {
  render: (args) => <MobileDocsNav nodes={args.nodes} iconBodyByKey={args.iconBodyByKey} />,
  async play({ canvasElement }) {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole("button"));
    const dialog = await within(canvasElement.ownerDocument.body).findByRole("dialog");
    await expect(dialog).toHaveAccessibleName();
    await expect(within(dialog).getByRole("link", { name: "Set up a workspace" })).toBeVisible();
  },
};

export const MobileEscape: Story = {
  globals: { locale: DEFAULT_LOCALE, theme: "dark" },
  render: (args) => <MobileDocsNav nodes={args.nodes} iconBodyByKey={args.iconBodyByKey} />,
  async play({ canvasElement }) {
    const canvas = within(canvasElement);
    const trigger = canvas.getByRole("button");
    await userEvent.click(trigger);
    const dialog = await within(canvasElement.ownerDocument.body).findByRole("dialog");
    await waitFor(() => expect(dialog).toBeVisible());
    await userEvent.keyboard("{Escape}");
    await waitFor(() => expect(dialog).not.toBeInTheDocument());
    await waitFor(() => expect(trigger).toHaveFocus());
  },
};
