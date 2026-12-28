/** @aiPurpose Review native Base UI sentinel behavior separately from axe's incomplete classification. */
import { afterEach, describe, expect, test } from "vitest";
import { userEvent } from "vitest/browser";
import { createRef, StrictMode, type Ref } from "react";
import { createRoot, type Root } from "react-dom/client";
import { flushSync } from "react-dom";
import { composeStory, type Meta } from "@storybook/nextjs-vite";
import * as a11y from "@storybook/addon-a11y/preview";
import { within } from "storybook/test";
import { Select } from "@base-ui/react/select";
import { Menu } from "@base-ui/react/menu";
import { Popover } from "@base-ui/react/popover";
import { NavigationMenu } from "@base-ui/react/navigation-menu";
import { Toast } from "@base-ui/react/toast";
import { Dialog } from "@base-ui/react/dialog";
// This bounded dependency regression intentionally targets the installed internal primitive.
import { FocusGuard, type FocusGuardEvent } from "../../node_modules/@base-ui/react/utils/FocusGuard.mjs";
import "@xsaas/app/host/src/app/globals.css";

const GUARD = "[data-base-ui-focus-guard]";
const meta = { title: "Dependency regression/Native focus guards", parameters: { a11y: { test: "error" } } } satisfies Meta;
const roots = new Set<Root>();
const containers = new Set<HTMLElement>();

afterEach(() => {
  flushSync(() => {
    for (const root of roots) {
      root.unmount();
    }
  });
  roots.clear();
  for (const container of containers) {
    container.remove();
  }
  containers.clear();
});

describe.sequential("native sentinel event ownership", () => {
  test("keeps the latest callback, real event targets, object/callback refs and detach cleanup", async () => {
    const container = document.createElement("div");
    document.body.appendChild(container);
    containers.add(container);
    const root = createRoot(container);
    roots.add(root);
    const objectRef = createRef<HTMLSpanElement>();
    const samples: { version: number; event: FocusEvent; current: HTMLSpanElement; related: EventTarget | null }[] = [];
    const detached: HTMLSpanElement[] = [];
    const attached: HTMLSpanElement[] = [];
    const legacyValues: (HTMLSpanElement | null)[] = [];
    const legacyRef = (element: HTMLSpanElement | null) => { legacyValues.push(element); };
    const callbackRef = (element: HTMLSpanElement | null) => {
      if (!element) {
        return;
      }
      attached.push(element);
      return () => { detached.push(element); };
    };
    function renderGuard({ version, ref, enabled = true }: { version: number; ref: Ref<HTMLSpanElement>; enabled?: boolean }) {
      flushSync(() => root.render(
        <StrictMode>
          <button type="button">Before guard</button>
          <FocusGuard ref={ref} onFocus={enabled ? (event: FocusGuardEvent) => {
            samples.push({ version, event, current: event.currentTarget, related: event.relatedTarget });
            container.querySelector<HTMLButtonElement>("button:last-child")?.focus();
          } : undefined} />
          <button type="button">After guard</button>
        </StrictMode>,
      ));
    }
    renderGuard({ version: 1, ref: objectRef });
    const before = within(container).getByRole("button", { name: "Before guard" });
    const after = within(container).getByRole("button", { name: "After guard" });
    const guard = objectRef.current;
    expect(guard).not.toBeNull();
    if (!guard) {
      throw new Error("Guard ref was not attached");
    }
    expect(typeof guard.onfocus).toBe("function");
    expect(guard).toHaveAttribute("aria-hidden", "true");
    expect(guard.tabIndex).toBe(0);
    before.focus();
    await userEvent.tab();
    expect(after).toHaveFocus();
    expect(samples).toHaveLength(1);
    expect(samples[0]?.version).toBe(1);
    expect(samples[0]?.current).toBe(guard);
    expect(samples[0]?.related).toBe(before);
    expect(samples[0]?.event).toBeInstanceOf(FocusEvent);
    expect(samples[0]?.event.type).toBe("focus");
    expect(samples[0]?.event.isTrusted).toBe(true);
    renderGuard({ version: 2, ref: objectRef });
    expect(objectRef.current).toBe(guard);
    before.focus();
    await userEvent.tab();
    expect(samples.map((sample) => sample.version)).toEqual([1, 2]);
    renderGuard({ version: 3, ref: callbackRef });
    expect(objectRef.current).toBeNull();
    expect(attached.at(-1)).toBe(guard);
    before.focus();
    await userEvent.tab();
    expect(samples.map((sample) => sample.version)).toEqual([1, 2, 3]);
    renderGuard({ version: 4, ref: callbackRef, enabled: false });
    expect(guard.onfocus).toBeNull();
    before.focus();
    await userEvent.tab();
    expect(guard).toHaveFocus();
    expect(samples).toHaveLength(3);
    renderGuard({ version: 5, ref: legacyRef });
    expect(legacyValues.at(-1)).toBe(guard);
    before.focus();
    await userEvent.tab();
    expect(samples.map((sample) => sample.version)).toEqual([1, 2, 3, 5]);
    flushSync(() => root.render(null));
    expect(guard.isConnected).toBe(false);
    expect(guard.onfocus).toBeNull();
    expect(legacyValues.at(-1)).toBeNull();
    expect(detached.filter((element) => element === guard).length).toBe(attached.length);
    guard.dispatchEvent(new FocusEvent("focus"));
    expect(samples).toHaveLength(4);
  });

  for (const mode of ["redirect", "no-handler", "no-op", "retain-hidden-focus"] as const) {
    test(`keeps axe classification separate from behavior: ${mode}`, async () => {
      const story = composeStory({
        render: () => <>
          <button type="button">Before sentinel</button>
          <FocusGuard onFocus={mode === "no-handler" ? undefined : (event: FocusGuardEvent) => {
            if (mode === "redirect") {
              document.querySelector<HTMLButtonElement>("[data-focus-destination]")?.focus();
            } else if (mode === "retain-hidden-focus") {
              event.currentTarget.focus();
            }
          }} />
          <button type="button" data-focus-destination>After sentinel</button>
        </>,
        async play({ canvasElement }) {
          const canvas = within(canvasElement);
          canvas.getByRole("button", { name: "Before sentinel" }).focus();
          await userEvent.tab();
          const guard = canvasElement.querySelector(GUARD);
          expect(guard).not.toBeNull();
          if (mode === "redirect") {
            expect(canvas.getByRole("button", { name: "After sentinel" })).toHaveFocus();
          } else {
            // These are behavioral negatives even when axe returns incomplete.
            expect(guard).toHaveFocus();
          }
        },
      }, meta, a11y);
      if (mode === "no-handler") {
        await expect(story.run()).rejects.toThrow(/aria-hidden-focus/);
        expect(story.reporting.reports).toEqual(expect.arrayContaining([expect.objectContaining({
          type: "a11y", result: expect.objectContaining({ violations: expect.arrayContaining([expect.objectContaining({ id: "aria-hidden-focus" })]) }),
        })]));
      } else {
        await story.run();
        expect(story.reporting.reports).toEqual(expect.arrayContaining([expect.objectContaining({
          type: "a11y", result: expect.objectContaining({ violations: [], incomplete: expect.arrayContaining([expect.objectContaining({ id: "aria-hidden-focus" })]) }),
        })]));
      }
    });
  }

  test("exercises all four Select guard entry/exit routes, native tab and portal re-entry tab stops", async () => {
    const closes: { reason: string; event: Event }[] = [];
    const story = composeStory({
      render: () => <>
        <button type="button">Before select</button>
        <Select.Root defaultValue="weekly" onOpenChange={(open, details) => {
          if (!open) {
            closes.push({ reason: details.reason, event: details.event });
          }
        }}>
          <Select.Trigger aria-label="Schedule"><Select.Value /></Select.Trigger>
          <Select.Portal>
            <Select.Positioner alignItemWithTrigger={false}>
              <Select.Popup aria-label="Schedule">
                <Select.Item value="weekly"><Select.ItemText>Weekly</Select.ItemText></Select.Item>
              </Select.Popup>
            </Select.Positioner>
          </Select.Portal>
        </Select.Root>
        <button type="button">After select</button>
      </>,
      async play({ canvasElement }) {
        const canvas = within(canvasElement);
        const body = within(document.body);
        const trigger = canvas.getByRole("combobox", { name: "Schedule" });
        const next = canvas.getByRole("button", { name: "After select" });
        async function open() {
          trigger.focus();
          await userEvent.keyboard("{Enter}");
          await expect.poll(() => body.getByRole("option", { name: "Weekly" }) === document.activeElement).toBe(true);
          const outside = [...canvasElement.querySelectorAll<HTMLSpanElement>(`${GUARD}[data-type=outside]`)];
          const inside = [...document.querySelectorAll<HTMLSpanElement>(`${GUARD}[data-type=inside]`)];
          expect(outside).toHaveLength(2);
          expect(inside).toHaveLength(2);
          expect([...outside, ...inside].every((guard) => typeof guard.onfocus === "function")).toBe(true);
          return { outside, inside, option: body.getByRole("option", { name: "Weekly" }) };
        }
        const guards = await open();
        const routes: Element[] = [];
        function record(event: FocusEvent) {
          if (event.target instanceof Element && event.target.matches(GUARD)) {
            routes.push(event.target);
          }
        }
        document.addEventListener("focus", record, true);
        try {
          // Programmatic focus dispatches real browser FocusEvents and reaches the
          // backward guards that Select's Shift+Tab key handler otherwise bypasses.
          trigger.focus();
          routes.length = 0;
          guards.outside[0]?.focus();
          expect(routes).toEqual([guards.outside[0], guards.inside[0]]);
          expect(guards.option).toHaveFocus();
          expect(guards.option.tabIndex).toBe(0);
          routes.length = 0;
          guards.inside[0]?.focus();
          expect(routes).toEqual([guards.inside[0], guards.outside[0]]);
          expect(trigger).toHaveFocus();
          // The backward exit disables portal tab stops. Re-enter through the
          // opposite outside guard before exercising the forward close path.
          routes.length = 0;
          guards.outside[1]?.focus();
          expect(routes).toEqual([guards.outside[1], guards.inside[1]]);
          expect(guards.option).toHaveFocus();
          expect(guards.option.tabIndex).toBe(0);
          routes.length = 0;
          await userEvent.tab();
          expect(routes).toEqual([guards.inside[1], guards.outside[1]]);
          expect(next).toHaveFocus();
          await expect.poll(() => body.queryByRole("listbox")).toBeNull();
          expect(closes.some((close) => close.reason === "focus-out" && close.event instanceof FocusEvent && close.event.type === "focus")).toBe(true);
          await open();
          await userEvent.tab({ shift: true });
          expect(trigger).toHaveFocus();
          await expect.poll(() => body.queryByRole("listbox")).toBeNull();
          expect(closes.some((close) => close.reason === "focus-out" && close.event instanceof KeyboardEvent)).toBe(true);
          await open();
          // Keep the final selected list open for the unchanged native axe gate.
        } finally {
          document.removeEventListener("focus", record, true);
        }
      },
    }, meta, a11y);
    await story.run();
  });

  test("preserves both modal guard redirects and Escape restoration", async () => {
    const story = composeStory({
      render: () => <Dialog.Root>
        <Dialog.Trigger>Open dialog</Dialog.Trigger>
        <Dialog.Portal><Dialog.Popup>
          <Dialog.Title>Dialog focus</Dialog.Title>
          <button type="button">First dialog action</button>
          <Dialog.Close>Close dialog</Dialog.Close>
        </Dialog.Popup></Dialog.Portal>
      </Dialog.Root>,
      async play({ canvasElement }) {
        const trigger = within(canvasElement).getByRole("button", { name: "Open dialog" });
        trigger.focus();
        await userEvent.keyboard("{Enter}");
        const dialog = await within(document.body).findByRole("dialog", { name: "Dialog focus" });
        const first = within(dialog).getByRole("button", { name: "First dialog action" });
        const last = within(dialog).getByRole("button", { name: "Close dialog" });
        await expect.poll(() => document.activeElement === first).toBe(true);
        const guards = [...document.querySelectorAll<HTMLSpanElement>(GUARD)];
        expect(guards).toHaveLength(2);
        expect(guards.every((guard) => typeof guard.onfocus === "function")).toBe(true);
        await userEvent.tab({ shift: true });
        await expect.poll(() => document.activeElement === last).toBe(true);
        await userEvent.tab();
        await expect.poll(() => document.activeElement === first).toBe(true);
        await userEvent.keyboard("{Escape}");
        await expect.poll(() => document.activeElement === trigger).toBe(true);
        await expect.poll(() => within(document.body).queryByRole("dialog")).toBeNull();
      },
    }, meta, a11y);
    await story.run();
  });

  for (const kind of ["menu", "popover"] as const) {
    test(`preserves ${kind} trigger guard close event, target, focus and single dispatch`, async () => {
      const closes: { reason: string; event: Event; trigger: Element | undefined }[] = [];
      const onOpenChange = (open: boolean, details: { reason: string; event: Event; trigger: Element | undefined }) => {
        if (!open) {
          closes.push(details);
        }
      };
      const story = composeStory({
        render: () => <>
          <button type="button">Before popup</button>
          {kind === "menu" ? <Menu.Root onOpenChange={onOpenChange}>
            <Menu.Trigger>Open popup</Menu.Trigger>
            <Menu.Portal><Menu.Positioner><Menu.Popup><Menu.Item>Popup item</Menu.Item></Menu.Popup></Menu.Positioner></Menu.Portal>
          </Menu.Root> : <Popover.Root onOpenChange={onOpenChange}>
            <Popover.Trigger>Open popup</Popover.Trigger>
            <Popover.Portal><Popover.Positioner><Popover.Popup aria-label="Popup"><button type="button">Popup item</button></Popover.Popup></Popover.Positioner></Popover.Portal>
          </Popover.Root>}
          <button type="button">After popup</button>
        </>,
        async play({ canvasElement }) {
          const canvas = within(canvasElement);
          const trigger = canvas.getByRole("button", { name: "Open popup" });
          for (const direction of ["before", "after"] as const) {
            trigger.focus();
            await userEvent.keyboard("{Enter}");
            await expect.poll(() => trigger.getAttribute("aria-expanded")).toBe("true");
            await expect.poll(() => canvasElement.querySelectorAll(GUARD).length).toBeGreaterThanOrEqual(2);
            const guard = direction === "before" ? trigger.previousElementSibling : trigger.nextElementSibling;
            expect(guard?.matches(GUARD)).toBe(true);
            if (!(guard instanceof HTMLElement)) {
              throw new Error("Trigger guard was not rendered beside the trigger");
            }
            const count = closes.length;
            within(document.body).getByText("Popup item").focus();
            guard.focus();
            await expect.poll(() => trigger.getAttribute("aria-expanded")).toBe("false");
            await expect.poll(() => document.activeElement === canvas.getByRole("button", { name: direction === "before" ? "Before popup" : "After popup" })).toBe(true);
            expect(closes.slice(count)).toHaveLength(1);
            expect(closes.at(-1)).toMatchObject({ reason: "focus-out", trigger: guard });
            expect(closes.at(-1)?.event).toBeInstanceOf(FocusEvent);
            expect(closes.at(-1)?.event.type).toBe("focus");
          }
        },
      }, meta, a11y);
      await story.run();
    });
  }

  test("keeps NavigationMenu guard entry, exit, inert recovery and native close reasons", async () => {
    const closes: { reason: string; event: Event }[] = [];
    const story = composeStory({
      render: () => <>
        <NavigationMenu.Root onValueChange={(value, details) => {
          if (value === null) {
            closes.push(details);
          }
        }}>
          <NavigationMenu.List><NavigationMenu.Item value="docs">
            <NavigationMenu.Trigger>Resources</NavigationMenu.Trigger>
            <NavigationMenu.Content><NavigationMenu.Link href="#reference">Reference</NavigationMenu.Link></NavigationMenu.Content>
          </NavigationMenu.Item></NavigationMenu.List>
          <NavigationMenu.Portal><NavigationMenu.Positioner><NavigationMenu.Popup><NavigationMenu.Viewport /></NavigationMenu.Popup></NavigationMenu.Positioner></NavigationMenu.Portal>
        </NavigationMenu.Root>
        <button type="button">After navigation</button>
      </>,
      async play({ canvasElement }) {
        const trigger = within(canvasElement).getByRole("button", { name: "Resources" });
        trigger.focus();
        await userEvent.keyboard("{ArrowDown}");
        await expect.poll(() => trigger.getAttribute("aria-expanded")).toBe("true");
        expect(trigger).toHaveFocus();
        const link = await within(document.body).findByRole("link", { name: "Reference" });
        expect(link).toBeVisible();
        await userEvent.tab();
        await expect.poll(() => document.activeElement === link).toBe(true);
        const outside = [...canvasElement.querySelectorAll<HTMLSpanElement>(GUARD)];
        const inside = [...document.querySelectorAll<HTMLSpanElement>(GUARD)].filter((guard) => !canvasElement.contains(guard));
        expect(outside).toHaveLength(2);
        expect(inside).toHaveLength(2);
        inside[0]?.focus();
        expect(trigger).toHaveFocus();
        outside[1]?.focus();
        expect(link).toHaveFocus();
        expect(link.closest("[inert]")).toBeNull();
        const count = closes.length;
        await userEvent.tab();
        await expect.poll(() => document.activeElement === within(canvasElement).getByRole("button", { name: "After navigation" })).toBe(true);
        await expect.poll(() => trigger.getAttribute("aria-expanded")).toBe("false");
        expect(closes.slice(count)).toHaveLength(1);
        expect(closes.at(-1)?.reason).toBe("focus-out");
        expect(closes.at(-1)?.event).toBeInstanceOf(FocusEvent);
        expect(closes.at(-1)?.event.type).toBe("focus");
      },
    }, meta, a11y);
    await story.run();
  });

  test("keeps Toast F6, native guard redirect, restoration and subsequent viewport re-entry", async () => {
    const manager = Toast.createToastManager();
    const story = composeStory({
      render: () => <Toast.Provider toastManager={manager} timeout={0}><ToastFixture /></Toast.Provider>,
      async play({ canvasElement }) {
        const add = within(canvasElement).getByRole("button", { name: "Create notice" });
        add.focus();
        await userEvent.keyboard("{Enter}");
        const viewport = await within(document.body).findByRole("region", { name: "Notifications" });
        const toast = viewport.querySelector<HTMLElement>("[data-toast]");
        expect(toast).not.toBeNull();
        await userEvent.keyboard("{F6}");
        expect(viewport).toHaveFocus();
        await userEvent.tab();
        expect(toast).toHaveFocus();
        await userEvent.tab();
        await expect.poll(() => document.activeElement === add).toBe(true);
        await expect.poll(() => viewport.hasAttribute("data-expanded")).toBe(false);
        await userEvent.keyboard("{F6}");
        expect(viewport).toHaveFocus();
        await expect.poll(() => viewport.hasAttribute("data-expanded")).toBe(true);
        await userEvent.tab({ shift: true });
        expect(add).toHaveFocus();
      },
    }, meta, a11y);
    await story.run();
  });
});

function ToastFixture() {
  const { add, toasts } = Toast.useToastManager();
  return <>
    <button type="button" onClick={() => add({ title: "Notice created" })}>Create notice</button>
    <Toast.Portal><Toast.Viewport>
      {toasts.map((toast) => <Toast.Root key={toast.id} toast={toast} data-toast><Toast.Title>{toast.title}</Toast.Title></Toast.Root>)}
    </Toast.Viewport></Toast.Portal>
  </>;
}
