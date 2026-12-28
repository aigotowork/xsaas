/** @aiPurpose Compose action selection, disabled work, recoverable feedback and undoable production toasts. */
"use client";

import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { useState } from "react";
import { toast } from "sonner";
import { expect, userEvent, waitFor, within } from "storybook/test";
import { Alert, AlertDescription, AlertTitle } from "../feedback/alert";
import { Skeleton } from "../feedback/skeleton";
import { Spinner } from "../feedback/spinner";
import { Toaster } from "../feedback/sonner";
import { Button } from "./button";
import { ButtonGroup } from "./button-group";
import ShinyButton from "./shiny-button";

const meta = {
  title: "Design system/Actions/Review and feedback",
  component: ReviewActions,
  subcomponents: { ButtonGroup, ShinyButton, Alert, Skeleton, Spinner, Toaster },
  args: { initialState: "ready" },
  render: (args, { globals }) => <ReviewActions {...args} theme={globals.theme === "dark" ? "dark" : "light"} />,
  parameters: { docs: { description: { component: "Production action and feedback primitives in a local review fixture. Selection and undo are local state. Pending work is an explicit fixture input, and Retry changes that fixture state without a network request. Toasts use the production host with the shared toolbar theme and are dismissed on teardown." } } },
  beforeEach() {
    return () => { toast.dismiss(); };
  },
} satisfies Meta<typeof ReviewActions>;

export default meta;
type Story = StoryObj<typeof meta>;

/** @aiPurpose Verify native keyboard order, disabled skipping, action selection and toast Undo. @aiUsage Leaves a second saved notification mounted for the accessibility gate. */
export const KeyboardAndUndo: Story = {
  async play({ canvasElement }) {
    const canvas = within(canvasElement);
    const body = within(canvasElement.ownerDocument.body);
    const today = canvas.getByRole("button", { name: "Today", pressed: true });
    await userEvent.tab();
    await expect(today).toHaveFocus();
    await userEvent.tab();
    const week = canvas.getByRole("button", { name: "This week" });
    await expect(week).toHaveFocus();
    await userEvent.keyboard(" ");
    await expect(week).toHaveAttribute("aria-pressed", "true");
    await expect(today).toHaveAttribute("aria-pressed", "false");
    await userEvent.tab();
    const save = canvas.getByRole("button", { name: "Save review" });
    await expect(save).toHaveFocus();
    await expect(canvas.getByRole("button", { name: "All history" })).toBeDisabled();
    await userEvent.keyboard("{Enter}");
    await body.findByText("Review saved");
    await expect(canvas.getByRole("status")).toHaveTextContent("Saved: This week");
    await userEvent.click(body.getByRole("button", { name: "Undo" }));
    await expect(canvas.getByRole("status")).toHaveTextContent("No saved review");
    await userEvent.click(save);
    await body.findByText("Review saved");
  },
};

/** @aiPurpose Present persistent pending content with names, skeletons and disabled native buttons. @aiUsage The fixture remains pending for the post-play scan, with no work scheduled. */
export const Pending: Story = {
  args: { initialState: "pending" },
  async play({ canvasElement }) {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole("status", { name: "Loading review" })).toHaveTextContent("Loading review…");
    await expect(canvas.getByRole("button", { name: "Save review" })).toBeDisabled();
    await expect(canvas.getByRole("button", { name: "Today" })).toBeDisabled();
  },
};

/** @aiPurpose Retain the recoverable error and named retry action for the native scan. @aiUsage Uses the existing destructive alert variant in dark mode. */
export const Failed: Story = {
  args: { initialState: "error" },
  globals: { theme: "dark" },
  async play({ canvasElement }) {
    const alert = within(canvasElement).getByRole("alert");
    await expect(alert).toHaveTextContent("Review unavailable");
    await expect(within(alert).getByRole("button", { name: "Retry" })).toBeEnabled();
  },
};

/** @aiPurpose Verify retry restores usable controls and permits a save. @aiUsage Recovery changes only local fixture data. */
export const Retry: Story = {
  args: { initialState: "error" },
  async play({ canvasElement }) {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole("button", { name: "Retry" }));
    await waitFor(() => expect(canvas.queryByRole("alert")).not.toBeInTheDocument());
    await expect(canvas.getByRole("button", { name: "Save review" })).toBeEnabled();
    await userEvent.click(canvas.getByRole("button", { name: "Save review" }));
    await expect(canvas.getByRole("status")).toHaveTextContent("Saved: Today");
  },
};

function ReviewActions({ initialState, theme = "light" }: ReviewActionsProps) {
  const [state, setState] = useState(initialState);
  const [range, setRange] = useState("Today");
  const [saved, setSaved] = useState<string | null>(null);
  const pending = state === "pending";

  function save() {
    setSaved(range);
    toast.success("Review saved", { action: { label: "Undo", onClick: () => setSaved(null) } });
  }

  return (
    <section aria-label="Review controls" className="flex max-w-lg flex-col gap-4 p-4">
      <ButtonGroup role="group" aria-label="Review window">
        {["Today", "This week"].map((value) => (
          <Button key={value} variant={range === value ? "default" : "outline"} aria-pressed={range === value} disabled={pending} onClick={() => setRange(value)}>{value}</Button>
        ))}
        <Button variant="outline" disabled>All history</Button>
      </ButtonGroup>
      {pending && (
        <div role="status" aria-label="Loading review" className="flex flex-col gap-3">
          <Skeleton aria-hidden="true" className="h-4 w-3/4" />
          <Skeleton aria-hidden="true" className="h-4 w-1/2" />
          <Spinner size="small">Loading review…</Spinner>
        </div>
      )}
      {state === "error" && (
        <Alert variant="destructive">
          <AlertTitle>Review unavailable</AlertTitle>
          <AlertDescription className="flex flex-col gap-2">
            <p>The previous selection is preserved. Try loading the review again.</p>
            <Button variant="outline" onClick={() => setState("ready")}>Retry</Button>
          </AlertDescription>
        </Alert>
      )}
      <ShinyButton type="button" disabled={state !== "ready"} onClick={save}>Save review</ShinyButton>
      {!pending && <output aria-live="polite">{saved ? `Saved: ${saved}` : "No saved review"}</output>}
      <Toaster theme={theme} duration={Infinity} />
    </section>
  );
}

interface ReviewActionsProps {
  initialState: "ready" | "pending" | "error";
  theme?: "light" | "dark";
}
