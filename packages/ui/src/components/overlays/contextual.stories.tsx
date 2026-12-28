/** @aiPurpose Exercise production supporting overlays without routes, services or copied modal implementations. */
"use client";

import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { useId, useState } from "react";
import { expect, userEvent, waitFor, within } from "storybook/test";
import { Button } from "../actions/button";
import { Checkbox } from "../forms/checkbox";
import { Label } from "../forms/label";
import { ScrollArea } from "../layout/scroll-area";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "./alert-dialog";
import { Popover, PopoverContent, PopoverTrigger } from "./popover";
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle, SheetTrigger } from "./sheet";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "./tooltip";

const meta = {
  title: "Design system/Overlays/Contextual review tools",
  component: ReviewTools,
  subcomponents: { Tooltip, Popover, AlertDialog, Sheet },
  parameters: { docs: { description: { component: "Real tooltip, contextual options, consequential confirmation and supporting sheet around one local review. Fixture actions only change local state. Each interaction preserves native focus and named content, then leaves its target overlay open for the host accessibility gate." } } },
} satisfies Meta<typeof ReviewTools>;

export default meta;
type Story = StoryObj<typeof meta>;

/** @aiPurpose Verify tooltip access by focus, independent button naming and Escape dismissal. @aiUsage Reopens the tooltip by keyboard for the native scan. */
export const KeyboardTooltip: Story = {
  async play({ canvasElement }) {
    // Base UI requires :focus-visible; trusted browser keys establish that modality.
    const keyboard = "__vitest_browser__" in globalThis
      ? (await import("vitest/browser")).userEvent
      : userEvent;
    const body = within(canvasElement.ownerDocument.body);
    const help = within(canvasElement).getByRole("button", { name: "Review help" });
    await keyboard.tab();
    await expect(help).toHaveFocus();
    await expect(help.matches(":focus-visible")).toBe(true);
    const tooltip = await body.findByRole("tooltip");
    await expect(tooltip).toHaveTextContent("Review notes are visible to everyone in this workspace.");
    await expect(help).toHaveAccessibleName("Review help");
    await expect(help).toHaveAccessibleDescription("Review notes are visible to everyone in this workspace.");
    await keyboard.keyboard("{Escape}");
    await waitFor(() => expect(body.queryByRole("tooltip")).not.toBeInTheDocument());
    await expect(help).toHaveFocus();
    await keyboard.tab();
    await expect(within(canvasElement).getByRole("button", { name: "Review options" })).toHaveFocus();
    await keyboard.tab({ shift: true });
    await expect(help).toHaveFocus();
    await expect(help.matches(":focus-visible")).toBe(true);
    await expect(await body.findByRole("tooltip")).toHaveTextContent("Review notes are visible to everyone in this workspace.");
  },
};

/** @aiPurpose Verify a contextual checkbox retains its value through Escape and reopen. @aiUsage Keeps the named popover open under dark tokens. */
export const RetainedPopover: Story = {
  globals: { theme: "dark" },
  async play({ canvasElement }) {
    const body = within(canvasElement.ownerDocument.body);
    const trigger = within(canvasElement).getByRole("button", { name: "Review options" });
    await userEvent.tab();
    await userEvent.tab();
    await expect(trigger).toHaveFocus();
    await userEvent.keyboard("{Enter}");
    const popover = await body.findByRole("dialog", { name: "Review options" });
    const retained = within(popover).getByRole("checkbox", { name: "Only retained reviews" });
    await waitFor(() => expect(retained).toHaveFocus());
    await userEvent.keyboard(" ");
    await expect(retained).toBeChecked();
    await userEvent.keyboard("{Escape}");
    await waitFor(() => expect(body.queryByRole("dialog")).not.toBeInTheDocument());
    await waitFor(() => expect(trigger).toHaveFocus());
    await userEvent.keyboard("{Enter}");
    await expect(within(await body.findByRole("dialog", { name: "Review options" })).getByRole("checkbox", { name: "Only retained reviews" })).toBeChecked();
  },
};

/** @aiPurpose Verify the consequential confirmation chooses cancel first and executes once by keyboard. @aiUsage Reopens the real alertdialog after asserting its local result. */
export const ConfirmDiscard: Story = {
  async play({ canvasElement }) {
    const canvas = within(canvasElement);
    const body = within(canvasElement.ownerDocument.body);
    const trigger = canvas.getByRole("button", { name: "Discard review" });
    await userEvent.click(trigger);
    const dialog = await body.findByRole("alertdialog", { name: "Discard the current review?" });
    const cancel = within(dialog).getByRole("button", { name: "Keep review" });
    await waitFor(() => expect(cancel).toHaveFocus());
    await expect(dialog).toHaveAccessibleDescription("Unsaved review notes will be removed from this local preview.");
    await userEvent.keyboard("{Enter}");
    await waitFor(() => expect(trigger).toHaveFocus());
    await expect(canvas.getByRole("status")).toHaveTextContent("Review retained");
    await userEvent.keyboard("{Enter}");
    await body.findByRole("alertdialog");
    await waitFor(() => expect(body.getByRole("button", { name: "Keep review" })).toHaveFocus());
    await userEvent.tab();
    await expect(body.getByRole("button", { name: "Confirm discard" })).toHaveFocus();
    await userEvent.keyboard("{Enter}");
    await expect(canvas.getByRole("status")).toHaveTextContent("Review discarded once");
    await waitFor(() => expect(trigger).toHaveFocus());
    await userEvent.keyboard("{Enter}");
    await body.findByRole("alertdialog");
  },
};

/** @aiPurpose Verify long sheet content, modal focus cycling, close naming and Escape return. @aiUsage Leaves the sheet open in dark mode and checks its viewport containment. */
export const LongSheet: Story = {
  globals: { theme: "dark" },
  async play({ canvasElement }) {
    const body = within(canvasElement.ownerDocument.body);
    const trigger = within(canvasElement).getByRole("button", { name: "Review details" });
    await userEvent.click(trigger);
    const dialog = await body.findByRole("dialog", { name: "Workspace review details" });
    const mark = within(dialog).getByRole("button", { name: "Mark reviewed" });
    await waitFor(() => expectFocusWithin(dialog));
    await expect(dialog).toHaveAccessibleDescription("Supporting notes for the selected workspace review.");
    await userEvent.click(mark);
    await userEvent.tab();
    await expect(within(dialog).getByRole("button", { name: "Close details" })).toHaveFocus();
    await userEvent.tab();
    await waitFor(() => expectFocusWithin(dialog));
    await userEvent.keyboard("{Escape}");
    await waitFor(() => expect(body.queryByRole("dialog")).not.toBeInTheDocument());
    await waitFor(() => expect(trigger).toHaveFocus());
    await userEvent.keyboard("{Enter}");
    const reopened = await body.findByRole("dialog", { name: "Workspace review details" });
    await waitFor(async () => {
      await expect(reopened.getBoundingClientRect().left).toBeGreaterThanOrEqual(0);
      await expect(reopened.getBoundingClientRect().right).toBeLessThanOrEqual(canvasElement.ownerDocument.documentElement.clientWidth);
    });
  },
};

function ReviewTools() {
  const id = useId();
  const [onlyRetained, setOnlyRetained] = useState(false);
  const [optionsOpen, setOptionsOpen] = useState(false);
  const [discarded, setDiscarded] = useState(0);
  const [reviewed, setReviewed] = useState(false);
  return (
    <section aria-label="Review tools" className="flex flex-col gap-4 p-4">
      <div className="flex flex-wrap gap-2">
        <TooltipProvider delayDuration={0}>
          <Tooltip>
            <TooltipTrigger aria-describedby={`${id}-help`} render={<Button variant="outline" />}>Review help</TooltipTrigger>
            <TooltipContent id={`${id}-help`}>Review notes are visible to everyone in this workspace.</TooltipContent>
          </Tooltip>
        </TooltipProvider>
        <Popover open={optionsOpen} onOpenChange={setOptionsOpen}>
          <PopoverTrigger render={<Button variant="outline" />}>Review options</PopoverTrigger>
          <PopoverContent aria-label="Review options">
            <div className="flex flex-col gap-4">
              <div className="flex items-center gap-2"><Checkbox id={`${id}-retained`} checked={onlyRetained} onCheckedChange={setOnlyRetained} /><Label htmlFor={`${id}-retained`}>Only retained reviews</Label></div>
              <Button onClick={() => setOptionsOpen(false)}>Apply options</Button>
            </div>
          </PopoverContent>
        </Popover>
        <AlertDialog>
          <AlertDialogTrigger render={<Button variant="destructive" />}>Discard review</AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogHeader><AlertDialogTitle>Discard the current review?</AlertDialogTitle><AlertDialogDescription>Unsaved review notes will be removed from this local preview.</AlertDialogDescription></AlertDialogHeader>
            <AlertDialogFooter><AlertDialogCancel>Keep review</AlertDialogCancel><AlertDialogAction onClick={() => setDiscarded((value) => value + 1)}>Confirm discard</AlertDialogAction></AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
        <Sheet>
          <SheetTrigger render={<Button variant="outline" />}>Review details</SheetTrigger>
          <SheetContent closeLabel="Close details">
            <SheetHeader><SheetTitle>Workspace review details</SheetTitle><SheetDescription>Supporting notes for the selected workspace review.</SheetDescription></SheetHeader>
            <ScrollArea role="region" aria-label="Supporting review notes" className="min-h-0 flex-1">
              <ol className="flex flex-col gap-4 p-4">{Array.from({ length: 12 }, (_, index) => <li key={index}>Note {index + 1}: preserve the working subject, selected content and keyboard position when disclosing supporting details.</li>)}</ol>
            </ScrollArea>
            <SheetFooter><Button onClick={() => setReviewed(true)}>{reviewed ? "Reviewed" : "Mark reviewed"}</Button></SheetFooter>
          </SheetContent>
        </Sheet>
      </div>
      <output aria-live="polite">{discarded ? `Review discarded ${discarded === 1 ? "once" : `${discarded} times`}` : "Review retained"}</output>
    </section>
  );
}

async function expectFocusWithin(dialog: HTMLElement) {
  const focused = dialog.ownerDocument.activeElement;
  if (!(focused instanceof HTMLElement)) {
    throw new Error("Expected an HTML control to receive focus inside the sheet");
  }
  await expect(dialog).toContainElement(focused);
}
