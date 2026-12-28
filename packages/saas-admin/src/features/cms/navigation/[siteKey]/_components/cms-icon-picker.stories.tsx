/** @aiPurpose Exercise native lazy icon selection, custom icon reuse and retained search failures. */
import { useState } from "react";
import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, fn, userEvent, waitFor, within } from "storybook/test";
import { Button } from "antd";
import { CmsIconPicker } from "./cms-icon-picker";
import { CmsIconPickerDialog, type CmsIconPickerProps } from "./cms-icon-picker-dialog";
import { CmsScenario, cmsScenarioMessages } from "../../../_components/scenarios/cms-scenario.preview.tsx";

import { searchCmsIconsAction } from "../../../_components/scenarios/cms-actions.mock.ts";

const selection = { key: "custom:editorial", icon: { markup: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path fill="currentColor" d="M4 4h16v16H4z"/></svg>' } };

const meta = {
  title: "CMS/Navigation icons", component: CmsIconPicker, subcomponents: { CmsIconPickerDialog },
  args: { open: false, onOpenChange: fn(), usedIcons: [selection], onSelect: fn() },
  decorators: [(Story, context) => <CmsScenario dark={context.globals.theme === "dark"}><Story /></CmsScenario>],
  render: (args) => <PickerScenario {...args} />,
} satisfies Meta<typeof CmsIconPicker>;
export default meta;
type Story = StoryObj<typeof meta>;

export const ReusePinnedIcon: Story = {
  async play({ canvasElement, globals, args }) {
    const { icon } = await cmsScenarioMessages(globals.locale);
    const canvas = within(canvasElement);
    const body = within(canvasElement.ownerDocument.body);
    const trigger = canvas.getByRole("button", { name: "Choose editorial icon" });
    await userEvent.click(trigger);
    const dialog = await body.findByRole("dialog");
    await userEvent.click(within(dialog).getByRole("button", { name: icon.chooseIcon({ key: selection.key }) }));
    await expect(args.onSelect).toHaveBeenCalledWith(selection);
    await waitFor(() => expect(body.queryByRole("dialog")).not.toBeInTheDocument());
    await waitFor(() => expect(trigger).toHaveFocus());
    await userEvent.click(trigger);
    const reopened = await body.findByRole("dialog");
    await waitFor(() => expect(reopened).toBeVisible());
  },
};
export const SearchFailure: Story = {
  beforeEach() {
    searchCmsIconsAction.mockResolvedValue({ serverError: { code: "SCENARIO_REFUSAL", message: "Scenario service unavailable" } });
  },
  args: { open: true }, render: (args) => <CmsIconPickerDialog {...args} />,
  async play({ canvasElement, globals }) {
    const { icon } = await cmsScenarioMessages(globals.locale);
    const body = within(canvasElement.ownerDocument.body);
    const dialog = await body.findByRole("dialog");
    await userEvent.type(within(dialog).getByRole("textbox", { name: icon.searchPlaceholder() }), "editorial");
    await expect(await within(dialog).findByRole("alert")).toHaveTextContent("Scenario service unavailable");
  },
};
export const DarkPinnedIcon: Story = { ...ReusePinnedIcon, globals: { theme: "dark" } };
function PickerScenario(args: CmsIconPickerProps) {
  const [open, setOpen] = useState(args.open);
  return <><Button onClick={() => setOpen(true)}>Choose editorial icon</Button>
    <CmsIconPicker {...args} open={open} onOpenChange={(next) => { setOpen(next); args.onOpenChange(next); }} /></>;
}
