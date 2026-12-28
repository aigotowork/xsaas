import { useCallback, useEffect, useMemo, useState } from "react";
import { createMemoryRouter, Outlet, RouterProvider } from "react-router";
import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, userEvent, within } from "storybook/test";
import { Button, Input } from "antd";
import { Link, RouterNavigationProvider } from "@xsaas/saas-client/runtime/navigation.tsx";
import { CmsScenario, cmsScenarioMessages } from "../../_components/scenarios/cms-scenario.preview";
import { useWarnAfterCmsWrite } from "../../_components/zone-purge-warning";
import { useWorkspaceLeaveGuard } from "./use-workspace-leave-guard";

const meta = {
  title: "CMS/Workspace navigation", component: LeaveGuardScenario,
  decorators: [(Story, context) => <CmsScenario dark={context.globals.theme === "dark"}><Story /></CmsScenario>],
} satisfies Meta<typeof LeaveGuardScenario>;
export default meta;
type Story = StoryObj<typeof meta>;

export const CancelAndContinue: Story = {
  async play({ canvasElement, globals }) {
    const { cms } = await cmsScenarioMessages(globals.locale);
    const canvas = within(canvasElement);
    await userEvent.type(canvas.getByRole("textbox", { name: "Draft title" }), "Unsaved title");
    await userEvent.click(canvas.getByRole("link", { name: "Return to collection" }));
    const document = within(canvasElement.ownerDocument.body);
    const confirmation = await document.findByRole("dialog", { name: cms.confirmTitle() });
    await expect(document.getAllByRole("dialog", { name: cms.confirmTitle() })).toHaveLength(1);
    await userEvent.click(within(confirmation).getByRole("button", { name: cms.cancel() }));
    await expect(canvas.getByRole("textbox", { name: "Draft title" })).toHaveValue("Unsaved title");
    await userEvent.click(canvas.getByRole("link", { name: "Return to collection" }));
    const second = await document.findByRole("dialog", { name: cms.confirmTitle() });
    await userEvent.click(within(second).getByRole("button", { name: cms.leaveEditor() }));
    await expect(await canvas.findByText("Collection destination")).toBeVisible();
  },
};

export const PostCommitWarningSurvivesNavigation: Story = {
  async play({ canvasElement, globals }) {
    const { cms } = await cmsScenarioMessages(globals.locale);
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole("button", { name: "Report delayed effect" }));
    await expect(await canvas.findByText(cms.postCommitFailedTitle())).toBeVisible();
    await userEvent.click(canvas.getByRole("link", { name: "Return to collection" }));
    await expect(await canvas.findByText("Collection destination")).toBeVisible();
    await expect(canvas.getByText(cms.postCommitFailedTitle())).toBeVisible();
  },
};

/** @aiPurpose Exercise real blockers and post-commit feedback through one isolated Admin-like router. @aiUsage Storybook mounts this beneath the production console and CMS feedback providers. */
function LeaveGuardScenario() {
  const router = useMemo(() => createMemoryRouter([{
    element: <RouterNavigationProvider><Outlet /></RouterNavigationProvider>,
    children: [
      { path: "/admin/cms/guard/new", element: <GuardEditor /> },
      { path: "/admin/cms/guard", element: <p>Collection destination</p> },
    ],
  }], { initialEntries: ["/admin/cms/guard/new"] }), []);
  useEffect(() => () => router.dispose(), [router]);
  return <RouterProvider router={router} />;
}

function GuardEditor() {
  const [value, setValue] = useState("");
  const enabled = useCallback(() => value.length > 0, [value]);
  const warn = useWarnAfterCmsWrite();
  useWorkspaceLeaveGuard({ enabled });
  return <div className="grid gap-4 p-4">
    <Input aria-label="Draft title" value={value} onChange={(event) => setValue(event.target.value)} />
    <Button onClick={() => warn({ postCommitFailed: true })}>Report delayed effect</Button>
    <Link href="/admin/cms/guard">Return to collection</Link>
  </div>;
}
