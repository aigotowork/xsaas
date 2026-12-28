/** @aiPurpose Preserve a real native a11y rejection and prove the next animated menu recovers focus. */
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { userEvent } from "vitest/browser";
import { composeStory } from "@storybook/nextjs-vite";
import * as a11y from "@storybook/addon-a11y/preview";
import { pauseAnimations } from "storybook/preview-api";
import { within } from "storybook/test";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@xsaas/ui/components/overlays/dropdown-menu.tsx";
import "@xsaas/app/host/src/app/globals.css";

describe.sequential("native failed scan followed by an animated story", () => {
  let previousStyle: HTMLStyleElement;
  let leakedStyle: HTMLStyleElement;
  let restorePrevious: () => void;
  const unrelatedStyle = document.createElement("style");

  beforeAll(() => {
    const previous = new Set(document.head.querySelectorAll("style"));
    restorePrevious = pauseAnimations();
    const added = [...document.head.querySelectorAll("style")].find((style) => !previous.has(style));
    if (!added) {
      throw new Error("Native pause style was not created");
    }
    previousStyle = added;
    previousStyle.media = "not all";
    unrelatedStyle.textContent = ".host-unrelated { animation-play-state: paused; }";
    document.head.appendChild(unrelatedStyle);
  });

  afterAll(() => {
    restorePrevious();
    unrelatedStyle.remove();
  });

  test("retains the native button-name a11y rejection and exposes its leaked pause artifact", async () => {
    const invalid = composeStory({ render: () => <button type="button" /> }, { title: "Host regression/Invalid accessible name", parameters: { a11y: { test: "error" } } }, a11y);
    await expect(invalid.run()).rejects.toThrow(/button-name/);
    const added = [...document.head.querySelectorAll("style")].find((style) => style !== previousStyle && style.textContent === previousStyle.textContent);
    expect(added).toBeDefined();
    if (!added) {
      throw new Error("Native failing scan did not leave the expected pause style");
    }
    leakedStyle = added;
    expect(previousStyle.isConnected).toBe(true);
    expect(unrelatedStyle.isConnected).toBe(true);
  });

  test("restores animation completion and native Escape focus in the next real menu", async () => {
    expect(leakedStyle.isConnected).toBe(false);
    expect(previousStyle.isConnected).toBe(true);
    expect(unrelatedStyle.isConnected).toBe(true);
    const next = composeStory({
      render: () => (
        <DropdownMenu>
          <DropdownMenuTrigger>Account</DropdownMenuTrigger>
          <DropdownMenuContent>
            <DropdownMenuItem>Preferences</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      ),
      async play({ canvasElement }) {
        const body = within(document.body);
        const trigger = within(canvasElement).getByRole("button", { name: "Account" });
        await userEvent.tab();
        expect(trigger).toHaveFocus();
        await userEvent.keyboard("{Enter}");
        const menu = await body.findByRole("menu");
        const animations = menu.getAnimations().filter((animation) => animation instanceof CSSAnimation);
        expect(animations.length).toBeGreaterThan(0);
        expect(animations.every((animation) => animation.playState !== "paused")).toBe(true);
        await Promise.all(animations.map((animation) => animation.finished));
        await expect.poll(() => body.getByRole("menuitem", { name: "Preferences" }) === document.activeElement).toBe(true);
        await userEvent.keyboard("{Escape}");
        await expect.poll(() => body.queryByRole("menu")).toBeNull();
        await expect.poll(() => document.activeElement === trigger).toBe(true);
      },
    }, { title: "Host regression/Next animated menu", parameters: { a11y: { test: "error" } } }, a11y);
    await next.run();
    expect(previousStyle.isConnected).toBe(true);
    expect(unrelatedStyle.isConnected).toBe(true);
  });
});
