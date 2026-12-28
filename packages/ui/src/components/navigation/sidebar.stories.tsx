/** @aiPurpose Exercise the responsive sidebar shell, location, tabs and caller-owned pagination. */
"use client";

import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { useState } from "react";
import { expect, userEvent, waitFor, within } from "storybook/test";
import { useMessages } from "@xsaas/i18n/client.ts";
import { clientCommonMessages } from "@xsaas/app/generated/i18n/messages.ts";
import { Breadcrumb, BreadcrumbItem, BreadcrumbLink, BreadcrumbList, BreadcrumbPage, BreadcrumbSeparator } from "./breadcrumb";
import { Pagination, PaginationContent, PaginationEllipsis, PaginationItem, PaginationLink, PaginationNext, PaginationPrevious } from "./pagination";
import { Sidebar, SidebarContent, SidebarFooter, SidebarGroup, SidebarGroupContent, SidebarGroupLabel, SidebarHeader, SidebarInset, SidebarMenu, SidebarMenuBadge, SidebarMenuButton, SidebarMenuItem, SidebarProvider, SidebarSeparator, SidebarTrigger, useSidebar } from "./sidebar";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "./tabs";

const meta = {
  title: "Design system/Navigation/Workspace shell",
  component: WorkspaceShell,
  subcomponents: { Sidebar, Breadcrumb, Tabs, Pagination },
  parameters: { docs: { description: { component: "Production responsive Sidebar with its provider, real Sheet on narrow viewports, breadcrumbs, tabs and pagination. Navigation and records are local fixture state; links prevent route changes. Sidebar cookie writes are captured at the document boundary and restored, so the preview does not change application preferences." } } },
  beforeEach() {
    const descriptor = Object.getOwnPropertyDescriptor(document, "cookie");
    let cookie = "";
    Object.defineProperty(document, "cookie", { configurable: true, get: () => cookie, set: (value: string) => { cookie = value; } });
    return () => {
      if (descriptor) {
        Object.defineProperty(document, "cookie", descriptor);
      } else {
        Reflect.deleteProperty(document, "cookie");
      }
    };
  },
} satisfies Meta<typeof WorkspaceShell>;

export default meta;
type Story = StoryObj<typeof meta>;

/** @aiPurpose Verify desktop collapse/shortcut and mobile focus trapping, Escape and return. @aiUsage Leaves the mobile sheet open and the desktop sidebar expanded for native scanning. */
export const ResponsiveNavigation: Story = {
  async play({ canvasElement, loaded }) {
    const sidebar = loaded.messages.Client.Sidebar;
    const canvas = within(canvasElement);
    const body = within(canvasElement.ownerDocument.body);
    const trigger = canvas.getByRole("button", { name: sidebar.toggle });
    const mobile = canvas.getByRole("main").getAttribute("data-mobile") === "true";
    await userEvent.tab();
    if (!mobile) {
      await expect(canvas.getByRole("button", { name: "Overview" })).toHaveFocus();
      await userEvent.tab();
      await expect(canvas.getByRole("button", { name: "Activity" })).toHaveFocus();
      await userEvent.tab();
    }
    await expect(trigger).toHaveFocus();
    await userEvent.keyboard("{Enter}");
    if (mobile) {
      const dialog = await body.findByRole("dialog", { name: sidebar.groups.platform });
      const overview = within(dialog).getByRole("button", { name: "Overview" });
      await waitFor(() => expect(overview).toHaveFocus());
      await userEvent.tab({ shift: true });
      await waitFor(() => expect(within(dialog).getByRole("button", { name: "Activity" })).toHaveFocus());
      await userEvent.tab();
      await waitFor(() => expect(overview).toHaveFocus());
      await userEvent.keyboard("{Escape}");
      await waitFor(() => expect(body.queryByRole("dialog")).not.toBeInTheDocument());
      await waitFor(() => expect(trigger).toHaveFocus());
      await userEvent.keyboard("{Enter}");
      await body.findByRole("dialog", { name: sidebar.groups.platform });
    } else {
      await expect(canvas.getByRole("main")).toHaveAttribute("data-navigation", "collapsed");
      await userEvent.keyboard("{Control>}b{/Control}");
      await expect(canvas.getByRole("main")).toHaveAttribute("data-navigation", "expanded");
      await expect(trigger).toHaveFocus();
    }
    await expect(canvasElement.scrollWidth).toBeLessThanOrEqual(canvasElement.ownerDocument.documentElement.clientWidth);
  },
};

/** @aiPurpose Verify tab/tabpanel names, discoverable disabled tabs, page selection and disabled pagination. @aiUsage Routing is intercepted by the fixture; dark tokens apply to the real shell. */
export const TabsAndPages: Story = {
  globals: { theme: "dark" },
  async play({ canvasElement }) {
    const canvas = within(canvasElement);
    const recent = canvas.getByRole("tab", { name: "Recent" });
    await userEvent.click(recent);
    await userEvent.keyboard("{ArrowRight}");
    const archived = canvas.getByRole("tab", { name: "Archived" });
    await expect(archived).toHaveFocus();
    await expect(archived).toHaveAttribute("aria-disabled", "true");
    await userEvent.keyboard("{Enter} ");
    await expect(recent).toHaveAttribute("aria-selected", "true");
    await expect(archived).toHaveAttribute("aria-selected", "false");
    await expect(canvas.getByRole("tabpanel", { name: "Recent" })).toBeVisible();
    await userEvent.keyboard("{ArrowRight}");
    const retained = canvas.getByRole("tab", { name: "Retained" });
    await expect(retained).toHaveFocus();
    await expect(retained).toHaveAttribute("aria-selected", "false");
    await expect(recent).toHaveAttribute("aria-selected", "true");
    await userEvent.keyboard("{Enter}");
    await expect(retained).toHaveAttribute("aria-selected", "true");
    await expect(canvas.getByRole("tabpanel", { name: "Retained" })).toHaveTextContent("Retained reviews remain available.");
    await userEvent.keyboard("{ArrowLeft}{ArrowLeft}");
    await expect(recent).toHaveFocus();
    await expect(retained).toHaveAttribute("aria-selected", "true");
    await userEvent.keyboard(" ");
    await expect(recent).toHaveAttribute("aria-selected", "true");
    const previous = canvas.getByRole("link", { name: "Previous page" });
    await expect(previous).toHaveAttribute("aria-disabled", "true");
    await userEvent.click(canvas.getByRole("link", { name: "Page 2" }));
    await expect(canvas.getByRole("link", { name: "Page 2" })).toHaveAttribute("aria-current", "page");
    await expect(canvas.getByRole("tabpanel", { name: "Recent" })).toHaveTextContent("Review page 2");
    await userEvent.click(canvas.getByRole("link", { name: "Previous page" }));
    await expect(canvas.getByRole("link", { name: "Page 1" })).toHaveAttribute("aria-current", "page");
    await expect(canvas.getByRole("navigation", { name: "Location" })).toHaveTextContent("Workspace");
    await expect(canvas.getByRole("link", { name: "Overview" })).toHaveAttribute("aria-current", "page");
  },
};

function WorkspaceShell() {
  const common = useMessages(clientCommonMessages);
  const [selection, setSelection] = useState("Overview");
  return (
    <SidebarProvider>
      <Sidebar closeLabel={common.close()} collapsible="icon">
        <SidebarHeader><p className="truncate font-semibold">Research workspace</p></SidebarHeader>
        <SidebarSeparator />
        <SidebarContent>
          <nav aria-label="Workspace">
            <SidebarGroup>
              <SidebarGroupLabel>Workspace</SidebarGroupLabel>
              <SidebarGroupContent>
                <SidebarMenu>
                  {["Overview", "Activity"].map((label) => (
                    <SidebarMenuItem key={label}>
                      <SidebarMenuButton isActive={selection === label} aria-current={selection === label ? "page" : undefined} onClick={() => setSelection(label)}><span>{label}</span></SidebarMenuButton>
                      {label === "Activity" && <SidebarMenuBadge>3</SidebarMenuBadge>}
                    </SidebarMenuItem>
                  ))}
                </SidebarMenu>
              </SidebarGroupContent>
            </SidebarGroup>
          </nav>
        </SidebarContent>
        <SidebarFooter><SidebarMenu><SidebarMenuItem><SidebarMenuButton disabled>Workspace settings</SidebarMenuButton></SidebarMenuItem></SidebarMenu></SidebarFooter>
      </Sidebar>
      <WorkspaceContent selection={selection} />
    </SidebarProvider>
  );
}

function WorkspaceContent({ selection }: { selection: string }) {
  const { state, isMobile } = useSidebar();
  const [page, setPage] = useState(1);
  return (
    <SidebarInset data-navigation={state} data-mobile={isMobile}>
      <header className="flex items-center gap-3 border-b p-4">
        <SidebarTrigger />
        <Breadcrumb aria-label="Location">
          <BreadcrumbList>
            <BreadcrumbItem><BreadcrumbLink href="#workspace" onClick={(event) => event.preventDefault()}>Workspace</BreadcrumbLink></BreadcrumbItem>
            <BreadcrumbSeparator />
            <BreadcrumbItem><BreadcrumbPage>{selection}</BreadcrumbPage></BreadcrumbItem>
          </BreadcrumbList>
        </Breadcrumb>
      </header>
      <section aria-label="Reviews" className="flex min-w-0 flex-col gap-4 p-4">
        <h1 className="text-xl font-semibold">{selection}</h1>
        <Tabs defaultValue="recent">
          <TabsList aria-label="Review collections">
            <TabsTrigger value="recent">Recent</TabsTrigger>
            <TabsTrigger value="archive" disabled>Archived</TabsTrigger>
            <TabsTrigger value="retained">Retained</TabsTrigger>
          </TabsList>
          <TabsContent value="recent">
            <p className="py-4">Review page {page}</p>
            <Pagination ariaLabel="Review pages">
              <PaginationContent>
                <PaginationItem><PaginationPrevious label="Previous" ariaLabel="Previous page" href="#previous" aria-disabled={page === 1} tabIndex={page === 1 ? -1 : 0} onClick={(event) => { event.preventDefault(); setPage(Math.max(1, page - 1)); }} /></PaginationItem>
                {[1, 2].map((value) => <PaginationItem key={value}><PaginationLink href={`#page-${value}`} aria-label={`Page ${value}`} isActive={page === value} onClick={(event) => { event.preventDefault(); setPage(value); }}>{value}</PaginationLink></PaginationItem>)}
                <PaginationItem><PaginationEllipsis label="More review pages" /></PaginationItem>
                <PaginationItem><PaginationNext label="Next" ariaLabel="Next page" href="#next" aria-disabled={page === 2} tabIndex={page === 2 ? -1 : 0} onClick={(event) => { event.preventDefault(); setPage(Math.min(2, page + 1)); }} /></PaginationItem>
              </PaginationContent>
            </Pagination>
          </TabsContent>
          <TabsContent value="retained">Retained reviews remain available.</TabsContent>
        </Tabs>
      </section>
    </SidebarInset>
  );
}
