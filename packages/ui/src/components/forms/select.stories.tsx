/** @aiPurpose Exercise production preference controls with labels, invalid descriptions and disabled inputs. */
"use client";

import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { useId, useState } from "react";
import { expect, userEvent, waitFor, within } from "storybook/test";
import { Checkbox } from "./checkbox";
import { Label } from "./label";
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectTrigger, SelectValue } from "./select";
import { Textarea } from "./textarea";

const NOTE_MAX_LENGTH = 280;
const FOCUS_TRACE_LIMIT = 64;
const HIT_STACK_LIMIT = 8;
const frequencies = [{ value: "daily", label: "Daily" }, { value: "weekly", label: "Weekly" }, { value: "archived", label: "Archived schedule" }];
const meta = {
  title: "Design system/Forms/Delivery preferences",
  component: DeliveryPreferences,
  subcomponents: { Checkbox, Label, Select, Textarea },
  args: { disabled: false, invalid: false },
  parameters: { docs: { description: { component: "Controlled production inputs with caller-owned fixture state, visible labels and error descriptions. The Select uses the local Base UI adapter and items map. No form schema, Action, email preference or persisted state is changed." } } },
} satisfies Meta<typeof DeliveryPreferences>;

export default meta;
type Story = StoryObj<typeof meta>;

/** @aiPurpose Verify checkbox Space, disabled options, selection and native portal focus redirects. @aiUsage Logs bounded structural focus evidence and leaves the selected listbox open for the native accessibility scan. */
export const KeyboardPreferences: Story = {
  async play({ canvasElement }) {
    // Native Tab must traverse the portal guards rather than simulate a focus target.
    const keyboard = "__vitest_browser__" in globalThis
      ? (await import("vitest/browser")).userEvent
      : userEvent;
    const canvas = within(canvasElement);
    const body = within(canvasElement.ownerDocument.body);
    const checkbox = canvas.getByRole("checkbox", { name: "Email summaries" });
    const trigger = canvas.getByRole("combobox", { name: "Delivery frequency" });
    const document = canvasElement.ownerDocument;
    const focusTrace: SelectFocusSample[] = [];
    let phase = "initial-controls";
    let playComplete = false;
    let droppedFocusEvents = 0;
    function recordFocus(event: FocusEvent) {
      if (focusTrace.length >= FOCUS_TRACE_LIMIT) {
        droppedFocusEvents += 1;
        return;
      }
      const sample: SelectFocusSample = {
        phase,
        trusted: event.isTrusted,
        target: describeFocusNode(event.target),
        from: describeFocusNode(event.relatedTarget),
        afterDispatch: null,
        redirectedWithoutDomOnfocus: false,
      };
      focusTrace.push(sample);
      // Capture before the native redirect; focus may move again after dispatch.
      queueMicrotask(() => {
        sample.afterDispatch = describeFocusNode(document.activeElement);
        sample.redirectedWithoutDomOnfocus = Boolean(sample.target?.guard)
          && sample.target?.nativeOnfocus === false && document.activeElement !== event.target;
      });
    }
    document.addEventListener("focus", recordFocus, true);
    try {
      await keyboard.tab();
      await expect(checkbox).toHaveFocus();
      await keyboard.keyboard(" ");
      await expect(checkbox).toBeChecked();
      await keyboard.tab();
      await expect(trigger).toHaveFocus();
      phase = "first-open-and-disabled-option";
      await keyboard.keyboard("{Enter}");
      const list = await body.findByRole("listbox", { name: "Delivery frequency" });
      const label = canvas.getByText("Delivery frequency");
      await expect(list).toHaveAttribute("aria-label", "Available schedules");
      await expect(list).toHaveAttribute("aria-labelledby", label.id);
      await expect(list).toHaveAccessibleName("Delivery frequency");
      await waitFor(() => expect(within(list).getByRole("option", { name: "Daily" })).toHaveFocus());
      const archived = within(list).getByRole("option", { name: "Archived schedule" });
      await expect(archived).toHaveAttribute("aria-disabled", "true");
      await keyboard.keyboard("{End}");
      await expect(archived).toHaveFocus();
      await keyboard.keyboard("{Enter}");
      await waitFor(() => expect(list).toBeVisible());
      await expect(trigger).toHaveTextContent("Daily");
      await expect(archived).toHaveAttribute("aria-selected", "false");
      phase = "select-weekly";
      await keyboard.keyboard("{ArrowUp}{Enter}");
      await waitFor(() => expect(body.queryByRole("listbox")).not.toBeInTheDocument());
      await expect(trigger).toHaveTextContent("Weekly");
      await waitFor(() => expect(trigger).toHaveFocus());
      await keyboard.keyboard("{Enter}");
      const boundaryList = await body.findByRole("listbox", { name: "Delivery frequency" });
      const boundarySelected = within(boundaryList).getByRole("option", { name: "Weekly" });
      await waitFor(() => expect(boundarySelected).toHaveFocus());
      // The nonmodal portal guards preserve the next control after the Select.
      await expect(boundarySelected).toHaveAttribute("aria-selected", "true");
      phase = "forward-tab-through-portal";
      await keyboard.tab();
      const notes = canvas.getByRole("textbox", { name: "Delivery notes" });
      await waitFor(() => expect(notes).toHaveFocus());
      await waitFor(() => expect(body.queryByRole("listbox")).not.toBeInTheDocument());
      await expect(focusTrace
        .filter((sample) => sample.phase === "forward-tab-through-portal" && sample.target?.guard)
        .map((sample) => sample.target?.guard?.type)).toEqual(["inside", "outside"]);
      await expect(trigger).toHaveTextContent("Weekly");
      phase = "notes-and-backward-reopen";
      await userEvent.clear(notes);
      await userEvent.type(notes, "Include the weekly accessibility review.");
      await expect(notes).toHaveValue("Include the weekly accessibility review.");
      await keyboard.tab({ shift: true });
      await expect(trigger).toHaveFocus();
      await keyboard.keyboard("{Enter}");
      const backwardList = await body.findByRole("listbox", { name: "Delivery frequency" });
      const backwardSelected = within(backwardList).getByRole("option", { name: "Weekly" });
      await waitFor(() => expect(backwardSelected).toHaveFocus());
      // Native list navigation consumes Shift+Tab, closes and returns to the trigger.
      phase = "backward-tab-native-close";
      await keyboard.tab({ shift: true });
      await waitFor(() => expect(trigger).toHaveFocus());
      await waitFor(() => expect(body.queryByRole("listbox")).not.toBeInTheDocument());
      await keyboard.tab({ shift: true });
      await waitFor(() => expect(checkbox).toHaveFocus());
      await expect(checkbox).toBeChecked();
      await expect(trigger).toHaveTextContent("Weekly");
      await keyboard.tab();
      await expect(trigger).toHaveFocus();
      phase = "escape-open-and-close";
      await keyboard.keyboard("{Enter}");
      const escapeList = await body.findByRole("listbox", { name: "Delivery frequency" });
      await waitFor(() => expect(within(escapeList).getByRole("option", { name: "Weekly" })).toHaveFocus());
      await keyboard.keyboard("{Escape}");
      await waitFor(() => expect(body.queryByRole("listbox")).not.toBeInTheDocument());
      await waitFor(() => expect(trigger).toHaveFocus());
      phase = "final-open-list";
      await keyboard.keyboard("{Enter}");
      const reopened = await body.findByRole("listbox", { name: "Delivery frequency" });
      const selected = within(reopened).getByRole("option", { name: "Weekly" });
      await waitFor(() => expect(selected).toHaveFocus());
      await expect(selected).toHaveAttribute("aria-selected", "true");
      await waitFor(() => expect(reopened).toBeVisible());
      playComplete = true;
    } finally {
      document.removeEventListener("focus", recordFocus, true);
      reportSelectFocus({ document, phase, playComplete, focusTrace, droppedFocusEvents });
    }
  },
};

/** @aiPurpose Preserve the invalid textarea, visible error and programmatic description. @aiUsage Error state stays mounted in dark mode; no validation service is called. */
export const InvalidNotes: Story = {
  args: { invalid: true },
  globals: { theme: "dark" },
  async play({ canvasElement }) {
    const notes = within(canvasElement).getByRole("textbox", { name: "Delivery notes" });
    await expect(notes).toHaveAttribute("aria-invalid", "true");
    await expect(notes).toHaveAccessibleDescription("Only include information suitable for every recipient. Add a note before continuing.");
  },
};

/** @aiPurpose Verify all native control contracts expose the disabled state. @aiUsage Demonstrates unavailable settings without hiding labels or descriptions. */
export const Disabled: Story = {
  args: { disabled: true },
  async play({ canvasElement }) {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole("checkbox", { name: "Email summaries" })).toHaveAttribute("aria-disabled", "true");
    await expect(canvas.getByRole("combobox", { name: "Delivery frequency" })).toBeDisabled();
    await expect(canvas.getByRole("textbox", { name: "Delivery notes" })).toBeDisabled();
  },
};

function DeliveryPreferences({ disabled, invalid }: DeliveryPreferencesProps) {
  const id = useId();
  const [enabled, setEnabled] = useState(false);
  const [frequency, setFrequency] = useState("daily");
  const [notes, setNotes] = useState(invalid ? "" : "Summarize changes for the whole workspace, including reviews from collaborators with longer names and multiple projects.");
  const hasError = invalid && notes.length === 0;

  return (
    <section aria-label="Delivery preferences" className="flex max-w-lg flex-col gap-4 p-4">
      <div className="flex items-center gap-2">
        <Checkbox id={`${id}-email`} checked={enabled} onCheckedChange={setEnabled} disabled={disabled} />
        <Label htmlFor={`${id}-email`}>Email summaries</Label>
      </div>
      <div className="flex flex-col gap-2">
        <Label id={`${id}-frequency-label`} htmlFor={`${id}-frequency`}>Delivery frequency</Label>
        <Select items={frequencies} value={frequency} onValueChange={setFrequency} disabled={disabled}>
          <SelectTrigger id={`${id}-frequency`}><SelectValue /></SelectTrigger>
          <SelectContent aria-label="Available schedules" aria-labelledby={`${id}-frequency-label`}>
            <SelectGroup>
              <SelectLabel>Available schedules</SelectLabel>
              {frequencies.map((item) => <SelectItem key={item.value} value={item.value} disabled={item.value === "archived"}>{item.label}</SelectItem>)}
            </SelectGroup>
          </SelectContent>
        </Select>
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor={`${id}-notes`}>Delivery notes</Label>
        <Textarea id={`${id}-notes`} maxLength={NOTE_MAX_LENGTH} value={notes} onChange={(event) => setNotes(event.target.value)} disabled={disabled} aria-invalid={hasError} aria-describedby={`${id}-hint${hasError ? ` ${id}-error` : ""}`} />
        <p id={`${id}-hint`} className="text-sm text-muted-foreground">Only include information suitable for every recipient.</p>
        {hasError && <p id={`${id}-error`} className="text-sm text-error-foreground">Add a note before continuing.</p>}
      </div>
    </section>
  );
}

function describeFocusNode(node: EventTarget | null) {
  if (!(node instanceof Element)) {
    return null;
  }
  const guard = node.hasAttribute("data-base-ui-focus-guard");
  return {
    tag: node.tagName.toLowerCase(),
    role: node.getAttribute("role"),
    guard: guard ? {
      type: node.getAttribute("data-type"),
      index: Array.from(node.ownerDocument.querySelectorAll("[data-base-ui-focus-guard]")).indexOf(node),
    } : null,
    tabIndex: node instanceof HTMLElement ? node.tabIndex : null,
    ariaHidden: node.getAttribute("aria-hidden"),
    nativeOnfocus: node instanceof HTMLElement && typeof node.onfocus === "function",
    open: node.hasAttribute("data-open"),
    closed: node.hasAttribute("data-closed"),
    expanded: node.getAttribute("aria-expanded"),
    selected: node.getAttribute("aria-selected"),
    inert: node.hasAttribute("inert"),
    baseUiInert: node.hasAttribute("data-base-ui-inert"),
  };
}

function describeFocusGeometry(node: Element | null) {
  if (!node) {
    return null;
  }
  const { x, y, width, height } = node.getBoundingClientRect();
  const style = node.ownerDocument.defaultView?.getComputedStyle(node);
  return {
    node: describeFocusNode(node),
    rect: { x, y, width, height },
    display: style?.display,
    visibility: style?.visibility,
    opacity: style?.opacity,
    pointerEvents: style?.pointerEvents,
    position: style?.position,
    clipPath: style?.clipPath,
  };
}

function reportSelectFocus({ document, ...trace }: SelectFocusReport) {
  const viewport = {
    width: document.defaultView?.innerWidth || document.documentElement.clientWidth,
    height: document.defaultView?.innerHeight || document.documentElement.clientHeight,
  };
  const list = document.querySelector('[role="listbox"]');
  const points = [[0.125, 0.125], [0.875, 0.125], [0.5, 0.5], [0.125, 0.875], [0.875, 0.875]];
  console.info("[select-native-focus]", JSON.stringify({
    ...trace,
    viewport,
    active: describeFocusNode(document.activeElement),
    trigger: describeFocusGeometry(document.querySelector('[role="combobox"]')),
    popup: describeFocusGeometry(list?.parentElement ?? null),
    list: describeFocusGeometry(list),
    guards: Array.from(document.querySelectorAll("[data-base-ui-focus-guard]"), describeFocusGeometry),
    backdrops: Array.from(document.querySelectorAll('[data-base-ui-inert][role="presentation"]'), describeFocusGeometry),
    hitStacks: points.map(([horizontal, vertical]) => {
      const x = viewport.width * horizontal;
      const y = viewport.height * vertical;
      const stack = document.elementsFromPoint(x, y);
      return { x, y, nodes: stack.slice(0, HIT_STACK_LIMIT).map(describeFocusNode), omitted: Math.max(0, stack.length - HIT_STACK_LIMIT) };
    }),
  }));
}

interface SelectFocusSample {
  phase: string;
  trusted: boolean;
  target: ReturnType<typeof describeFocusNode>;
  from: ReturnType<typeof describeFocusNode>;
  afterDispatch: ReturnType<typeof describeFocusNode>;
  redirectedWithoutDomOnfocus: boolean;
}

interface SelectFocusReport {
  document: Document;
  phase: string;
  playComplete: boolean;
  focusTrace: SelectFocusSample[];
  droppedFocusEvents: number;
}

interface DeliveryPreferencesProps {
  disabled: boolean;
  invalid: boolean;
}
