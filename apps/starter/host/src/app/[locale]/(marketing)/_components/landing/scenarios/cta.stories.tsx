/** @aiPurpose Exercise clipboard success, refusal and keyboard accessibility using the real clone action. */
import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, fn, userEvent, waitFor, within } from "storybook/test";
import { GITHUB_REPO_URL } from "@xsaas/app/config/constants.ts";
import { DEFAULT_LOCALE, isKnownLocale } from "@xsaas/app/config/i18n/config.ts";
import { CallToAction } from "../cta";
import { landingCatalogs } from "./landing.fixture.ts";

const meta = {
  title: "Marketing/Landing/Clone action",
  component: CallToAction,
  parameters: { docs: { description: { component: "Clone command and repository/demo entry points. A successful clipboard write shows a temporary copied label. Clipboard denial must not report success and must allow retry. The clipboard adapter is simulated; application navigation is verified separately." } } },
} satisfies Meta<typeof CallToAction>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Ready: Story = {
  parameters: { docs: { description: { story: "LAND-CTA-01. The visitor sees the exact repository clone command and accessible copy action before interacting." } } },
  async play({ canvasElement }) {
    await expect(within(canvasElement).getByText(`git clone ${GITHUB_REPO_URL}.git`)).toBeVisible();
  },
};

export const CopyAndReset: Story = {
  tags: ["interaction"],
  beforeEach: installClipboard,
  parameters: { docs: { description: { story: "LAND-CTA-02. Copy the command, observe copied feedback, then wait for the action to become available again. Verify the independent clipboard write argument." } } },
  async play({ canvasElement, globals, step }) {
    const locale = isKnownLocale(globals.locale) ? globals.locale : DEFAULT_LOCALE;
    const messages = landingCatalogs[locale].Client;
    const canvas = within(canvasElement);
    await step("Copy the displayed clone command", async () => {
      await userEvent.tab();
      await expect(canvas.getByRole("button", { name: messages.Landing.Cta.copyAriaLabel })).toHaveFocus();
      await userEvent.keyboard(" ");
      await expect(navigator.clipboard.writeText).toHaveBeenCalledWith(`git clone ${GITHUB_REPO_URL}.git`);
      await expect(canvas.getByRole("button", { name: messages.Common.copied })).toBeVisible();
      await expect(canvas.getByRole("button", { name: messages.Common.copied })).toHaveFocus();
    });
    await step("Return to the idle action", async () => {
      await waitFor(() => expect(canvas.getByRole("button", { name: messages.Landing.Cta.copyAriaLabel })).toBeVisible(), { timeout: 3500 });
    });
  },
};

export const DeniedThenRetried: Story = {
  tags: ["interaction"],
  beforeEach: installClipboard,
  parameters: { docs: { description: { story: "LAND-CTA-03. The browser first refuses clipboard access. The UI must keep the copy action and show no success; a later permitted retry succeeds. The refusal is a browser API stub, not a backend failure." } } },
  async play({ canvasElement, globals, step }) {
    const locale = isKnownLocale(globals.locale) ? globals.locale : DEFAULT_LOCALE;
    const messages = landingCatalogs[locale].Client;
    const canvas = within(canvasElement);
    const writeText = fn().mockRejectedValueOnce(new DOMException("Clipboard denied", "NotAllowedError")).mockResolvedValue(undefined);
    Object.defineProperty(navigator.clipboard, "writeText", { configurable: true, value: writeText });
    await step("Refuse the first copy attempt", async () => {
      await userEvent.click(canvas.getByRole("button", { name: messages.Landing.Cta.copyAriaLabel }));
      await expect(writeText).toHaveBeenCalledTimes(1);
      await expect(canvas.queryByRole("button", { name: messages.Common.copied })).not.toBeInTheDocument();
    });
    await step("Retry after permission becomes available", async () => {
      await userEvent.click(canvas.getByRole("button", { name: messages.Landing.Cta.copyAriaLabel }));
      await expect(writeText).toHaveBeenCalledTimes(2);
      await expect(canvas.getByRole("button", { name: messages.Common.copied })).toBeVisible();
    });
  },
};

/**
 * @aiPurpose Keep clipboard refusal mounted for accessibility and retained-focus assertions.
 * @aiUsage Run with the controlled clipboard fixture; no system clipboard write occurs.
 */
export const ClipboardDenied: Story = {
  tags: ["interaction"],
  beforeEach: installClipboard,
  parameters: { docs: { description: { story: "LAND-CTA-04. Clipboard refusal leaves the named action available and focused without copied feedback. Keep the refused state mounted for the native accessibility scan." } } },
  async play({ canvasElement, globals }) {
    const locale = isKnownLocale(globals.locale) ? globals.locale : DEFAULT_LOCALE;
    const messages = landingCatalogs[locale].Client;
    const canvas = within(canvasElement);
    const writeText = fn().mockRejectedValue(new DOMException("Clipboard denied", "NotAllowedError"));
    Object.defineProperty(navigator.clipboard, "writeText", { configurable: true, value: writeText });
    const copy = canvas.getByRole("button", { name: messages.Landing.Cta.copyAriaLabel });
    await userEvent.click(copy);
    await expect(writeText).toHaveBeenCalledWith(`git clone ${GITHUB_REPO_URL}.git`);
    await expect(copy).toHaveFocus();
    await expect(copy).toHaveAccessibleName(messages.Landing.Cta.copyAriaLabel);
    await expect(canvas.queryByRole("button", { name: messages.Common.copied })).not.toBeInTheDocument();
  },
};

function installClipboard() {
  const descriptor = Object.getOwnPropertyDescriptor(navigator, "clipboard");
  Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: fn().mockResolvedValue(undefined) } });
  return () => {
    if (descriptor) {
      Object.defineProperty(navigator, "clipboard", descriptor);
    } else {
      Reflect.deleteProperty(navigator, "clipboard");
    }
  };
}
