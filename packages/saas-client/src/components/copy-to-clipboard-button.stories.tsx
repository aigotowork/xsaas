/** @aiPurpose Verify shared clipboard feedback and retry with an isolated browser API adapter. */
import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { toast } from "sonner";
import { expect, fn, userEvent, waitFor, within } from "storybook/test";
import { Toaster } from "@xsaas/ui/components/feedback/sonner.tsx";
import { DEFAULT_LOCALE, isKnownLocale } from "@xsaas/app/config/i18n/config.ts";
import { clientCommonMessages } from "@xsaas/app/generated/i18n/messages.ts";
import { getMessages } from "@xsaas/i18n/translator.ts";
import { CopyToClipboardButton } from "./copy-to-clipboard-button";

const writeText = fn<(value: string) => Promise<void>>();
const meta = {
  title: "Shared components/Copy value",
  component: CopyToClipboardButton,
  args: { value: "fixture-connection-id", label: "Copy connection identifier" },
  render: (args, { globals }) => (
    <div className="flex items-center gap-2 p-4">
      <code>{args.value}</code>
      <CopyToClipboardButton {...args} />
      <Toaster theme={globals.theme === "dark" ? "dark" : "light"} richColors duration={Infinity} />
    </div>
  ),
  parameters: { docs: { description: { component: "The real icon-only copy action and production toast host. Clipboard writes are a restored per-story adapter; no system clipboard is touched. The accessible name remains stable after success and failure. Copied state lasts for this component mount; no reset timer is promised." } } },
  beforeEach() {
    const descriptor = Object.getOwnPropertyDescriptor(navigator, "clipboard");
    writeText.mockReset().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText } });
    return () => {
      toast.dismiss();
      if (descriptor) {
        Object.defineProperty(navigator, "clipboard", descriptor);
      } else {
        Reflect.deleteProperty(navigator, "clipboard");
      }
    };
  },
} satisfies Meta<typeof CopyToClipboardButton>;

export default meta;
type Story = StoryObj<typeof meta>;

/** @aiPurpose Verify keyboard copying and visible production success feedback. @aiUsage Uses catalog copy from the active toolbar locale. */
export const KeyboardCopy: Story = {
  async play({ canvasElement, globals, args }) {
    const locale = isKnownLocale(globals.locale) ? globals.locale : DEFAULT_LOCALE;
    const common = await getMessages({ locale, module: clientCommonMessages });
    const button = within(canvasElement).getByRole("button", { name: args.label });
    await userEvent.tab();
    await expect(button).toHaveFocus();
    await userEvent.keyboard("{Enter}");
    await expect(writeText).toHaveBeenCalledWith(args.value);
    await within(canvasElement.ownerDocument.body).findByText(common.copied());
    await expect(button).toHaveFocus();
    await expect(button).toHaveAccessibleName(args.label);
  },
};

/** @aiPurpose Keep clipboard refusal visible for the accessibility gate. @aiUsage The denied API leaves the named copy action enabled and focused. */
export const ClipboardDenied: Story = {
  async play({ canvasElement, globals, args }) {
    const locale = isKnownLocale(globals.locale) ? globals.locale : DEFAULT_LOCALE;
    const common = await getMessages({ locale, module: clientCommonMessages });
    writeText.mockRejectedValue(new DOMException("Fixture refusal", "NotAllowedError"));
    const button = within(canvasElement).getByRole("button", { name: args.label });
    await userEvent.click(button);
    await within(canvasElement.ownerDocument.body).findByText(common.copyFailed());
    await expect(button).toBeEnabled();
    await expect(button).toHaveFocus();
    await expect(writeText).toHaveBeenCalledWith(args.value);
  },
};

/** @aiPurpose Demonstrate a permitted retry after browser refusal. @aiUsage Ends with success feedback in dark mode; adapters and toasts are cleaned up. */
export const DeniedThenRetried: Story = {
  globals: { theme: "dark" },
  async play({ canvasElement, globals, args }) {
    const locale = isKnownLocale(globals.locale) ? globals.locale : DEFAULT_LOCALE;
    const common = await getMessages({ locale, module: clientCommonMessages });
    const body = within(canvasElement.ownerDocument.body);
    writeText.mockRejectedValueOnce(new DOMException("Fixture refusal", "NotAllowedError"));
    const button = within(canvasElement).getByRole("button", { name: args.label });
    await userEvent.click(button);
    await body.findByText(common.copyFailed());
    await userEvent.keyboard("{Enter}");
    await body.findByText(common.copied());
    await waitFor(() => expect(writeText).toHaveBeenCalledTimes(2));
    await expect(button).toHaveFocus();
  },
};
