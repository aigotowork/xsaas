/** @aiPurpose Verify the production command dialog with caller-owned filtering and controlled local selection. */
"use client";

import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { useState } from "react";
import { expect, userEvent, waitFor, within } from "storybook/test";
import { Button } from "../actions/button";
import { CommandDialog, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList, CommandShortcut } from "./command";
import { DialogDescription, DialogTitle } from "./dialog";

const commands = ["Keyboard review", "Content review", "Billing review"];
const QUERY_MAX_LENGTH = 80;
const meta = {
  title: "Design system/Overlays/Find a review",
  component: ReviewCommands,
  subcomponents: { CommandDialog, CommandInput, CommandList, CommandItem },
  parameters: { docs: { description: { component: "Production command modal with an explicit title/description, named search and results. Filtering is caller-owned, as in DocsSearch; selection only updates an output. No route changes, document search request or service calls occur. Empty results remain mounted for the native scan." } } },
} satisfies Meta<typeof ReviewCommands>;

export default meta;
type Story = StoryObj<typeof meta>;

/** @aiPurpose Verify keyboard filtering and selection with focus returned to the opening action. @aiUsage Reopens with a retained query and named results for native scanning. */
export const FilterAndSelect: Story = {
  async play({ canvasElement }) {
    const canvas = within(canvasElement);
    const body = within(canvasElement.ownerDocument.body);
    const trigger = canvas.getByRole("button", { name: "Find a review" });
    await userEvent.tab();
    await expect(trigger).toHaveFocus();
    await userEvent.keyboard("{Enter}");
    const dialog = await body.findByRole("dialog", { name: "Find a workspace review" });
    const input = within(dialog).getByRole("combobox", { name: "Search reviews" });
    await waitFor(() => expect(input).toHaveFocus());
    await userEvent.type(input, "Keyboard");
    await within(dialog).findByRole("option", { name: "Keyboard review" });
    await expect(within(dialog).queryByRole("option", { name: "Content review" })).not.toBeInTheDocument();
    await userEvent.keyboard("{ArrowDown}{Enter}");
    await waitFor(() => expect(body.queryByRole("dialog")).not.toBeInTheDocument());
    await expect(canvas.getByRole("status")).toHaveTextContent("Selected: Keyboard review");
    await waitFor(() => expect(trigger).toHaveFocus());
    await userEvent.keyboard("{Enter}");
    const reopened = await body.findByRole("dialog", { name: "Find a workspace review" });
    await expect(within(reopened).getByRole("combobox", { name: "Search reviews" })).toHaveValue("Keyboard");
    await waitFor(async () => {
      await expect(within(reopened).getByRole("listbox", { name: "Matching reviews" })).toBeVisible();
      await expect(within(reopened).getByRole("option", { name: "Keyboard review" })).toBeVisible();
    });
    await expect(within(reopened).queryByRole("option", { name: "Content review" })).not.toBeInTheDocument();
  },
};

/** @aiPurpose Retain the no-results state after a real search input change. @aiUsage Uses dark tokens and exposes a named empty result rather than a fabricated option. */
export const NoResults: Story = {
  globals: { theme: "dark" },
  async play({ canvasElement }) {
    const body = within(canvasElement.ownerDocument.body);
    await userEvent.click(within(canvasElement).getByRole("button", { name: "Find a review" }));
    const dialog = await body.findByRole("dialog", { name: "Find a workspace review" });
    await userEvent.type(within(dialog).getByRole("combobox", { name: "Search reviews" }), "unmatched-review");
    const empty = await within(dialog).findByRole("status");
    await expect(empty).toHaveTextContent("No reviews match this search.");
    await expect(empty).toBeVisible();
    const list = within(dialog).getByRole("listbox", { name: "Matching reviews" });
    await expect(list).not.toContainElement(empty);
    await expect(within(dialog).queryAllByRole("option")).toHaveLength(0);
    await expect(within(dialog).getByRole("combobox", { name: "Search reviews" })).toHaveFocus();
  },
};

function ReviewCommands() {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [selection, setSelection] = useState("None");
  const visible = commands.filter((command) => command.toLowerCase().includes(query.toLowerCase()));

  function select(value: string) {
    setSelection(value);
    setOpen(false);
  }

  return (
    <section aria-label="Review search" className="flex flex-col gap-4 p-4">
      <Button variant="outline" onClick={() => setOpen(true)}>Find a review</Button>
      <output aria-live="polite">Selected: {selection}</output>
      <CommandDialog closeLabel="Close review search" open={open} onOpenChange={setOpen}>
        <DialogTitle className="sr-only">Find a workspace review</DialogTitle>
        <DialogDescription className="sr-only">Search the available local workspace reviews.</DialogDescription>
        <CommandInput aria-label="Search reviews" placeholder="Search reviews" maxLength={QUERY_MAX_LENGTH} value={query} onValueChange={setQuery} />
        <CommandEmpty>{visible.length === 0 ? "No reviews match this search." : null}</CommandEmpty>
        <CommandList aria-label="Matching reviews">
          {visible.length > 0 && (
            <CommandGroup heading="Available reviews">
              {visible.map((command) => <CommandItem key={command} value={command} onSelect={select}>{command}</CommandItem>)}
              <CommandItem value="publish" disabled>Publish review<CommandShortcut aria-hidden="true">Unavailable</CommandShortcut></CommandItem>
            </CommandGroup>
          )}
        </CommandList>
      </CommandDialog>
    </section>
  );
}
