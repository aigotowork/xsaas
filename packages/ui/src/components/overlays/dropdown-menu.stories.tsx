/** @aiPurpose Verify real menu radio selection and keyboard focus restoration in light and dark. */
"use client";

import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { useState } from "react";
import { expect, userEvent, waitFor, within } from "storybook/test";
import { useMessages } from "@xsaas/i18n/client.ts";
import { clientThemeSwitchMessages } from "@xsaas/app/generated/i18n/messages.ts";
import { Button } from "../actions/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuGroup, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuTrigger } from "./dropdown-menu";

const meta = {
  title: "Design system/Overlays/Menu selection",
  component: SelectionMenu,
  parameters: { docs: { description: { component: "Representative production DropdownMenu radio selection with existing theme labels. Selection is local fixture state; the toolbar controls the rendered theme. Keyboard selection, Escape and focus restoration precede the native scan with the menu open." } } },
} satisfies Meta<typeof SelectionMenu>;

export default meta;
type Story = StoryObj<typeof meta>;

/**
 * @aiPurpose Scan an open menu after keyboard selection and focus-restoration checks.
 * @aiUsage Run with the shared locale and theme environment; selection has no persistent effects.
 */
export const KeyboardSelection: Story = {
  tags: ["interaction"],
  async play({ canvasElement, loaded, step }) {
    const theme = loaded.messages.Client.ThemeSwitch;
    const body = within(canvasElement.ownerDocument.body);
    const trigger = within(canvasElement).getByRole("button", { name: theme.toggle });
    await step("Open and change the selected item by keyboard", async () => {
      await userEvent.tab();
      await expect(trigger).toHaveFocus();
      await userEvent.keyboard("{Enter}");
      const menu = await body.findByRole("menu");
      await expect(within(menu).getByRole("menuitemradio", { name: theme.light })).toHaveAttribute("aria-checked", "true");
      await userEvent.keyboard("{End}");
      await expect(within(menu).getByRole("menuitemradio", { name: theme.system })).toHaveFocus();
      await userEvent.keyboard("{Enter}");
      await waitFor(() => expect(body.queryByRole("menu")).not.toBeInTheDocument());
      await waitFor(() => expect(trigger).toHaveFocus());
    });
    await step("Retain selection on reopen and restore focus after Escape", async () => {
      await userEvent.keyboard("{Enter}");
      const menu = await body.findByRole("menu");
      await expect(within(menu).getByRole("menuitemradio", { name: theme.system })).toHaveAttribute("aria-checked", "true");
      await expect(within(menu).getByRole("menuitemradio", { name: theme.light })).toHaveAttribute("aria-checked", "false");
      await userEvent.keyboard("{Escape}");
      await waitFor(() => expect(body.queryByRole("menu")).not.toBeInTheDocument());
      await waitFor(() => expect(trigger).toHaveFocus());
      await userEvent.keyboard("{Enter}");
      await body.findByRole("menu");
    });
  },
};

/**
 * @aiPurpose Verify the open selected menu uses the shared dark portal theme.
 * @aiUsage Reuses the same keyboard sequence under dark tokens.
 */
export const DarkKeyboardSelection: Story = { ...KeyboardSelection, globals: { theme: "dark" } };

function SelectionMenu() {
  const theme = useMessages(clientThemeSwitchMessages);
  const [selection, setSelection] = useState("light");
  return (
    <DropdownMenu>
      <DropdownMenuTrigger render={<Button variant="outline" />}>{theme.toggle()}</DropdownMenuTrigger>
      <DropdownMenuContent aria-label={theme.toggle()}>
        <DropdownMenuGroup>
          <DropdownMenuRadioGroup value={selection} onValueChange={setSelection}>
            <DropdownMenuRadioItem value="light" closeOnClick>{theme.light()}</DropdownMenuRadioItem>
            <DropdownMenuRadioItem value="dark" closeOnClick>{theme.dark()}</DropdownMenuRadioItem>
            <DropdownMenuRadioItem value="system" closeOnClick>{theme.system()}</DropdownMenuRadioItem>
          </DropdownMenuRadioGroup>
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
