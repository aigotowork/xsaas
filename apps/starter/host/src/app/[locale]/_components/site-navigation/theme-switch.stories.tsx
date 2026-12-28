/** @aiPurpose Exercise real theme selection while restoring browser preference state. */
import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, userEvent, waitFor, within } from "storybook/test";
import { ThemeProvider } from "@xsaas/app/host/src/app/[locale]/_components/runtime/theme.provider.tsx";
import { DEFAULT_LOCALE } from "@xsaas/app/config/i18n/config.ts";
import { getMessages } from "@xsaas/i18n/translator.ts";
import { clientThemeSwitchMessages } from "@xsaas/app/generated/i18n/messages.ts";
import ThemeSwitch from "./theme-switch";

const storageKey = "storybook-public-theme";
const messages = await getMessages({ locale: DEFAULT_LOCALE, module: clientThemeSwitchMessages });
const meta = {
  title: "Public site/Navigation/Theme",
  component: ThemeSwitch,
  parameters: { docs: { description: { component: "The production theme menu runs inside the application's next-themes provider, including its client hydration-script policy. Selection changes the document theme; the dedicated preview preference and document classes are restored afterward. The selection scene awaits menu removal and restored trigger focus. System theme follows the browser and is inspected as an available choice rather than assumed light/dark." } } },
  decorators: [(Story) => <ThemeProvider attribute="class" defaultTheme="light" enableSystem={false} storageKey={storageKey}><div className="p-6"><Story /></div></ThemeProvider>],
  beforeEach() {
    const stored = localStorage.getItem(storageKey);
    const classes = document.documentElement.className;
    const colorScheme = document.documentElement.style.colorScheme;
    localStorage.removeItem(storageKey);
    return () => {
      if (stored === null) {
        localStorage.removeItem(storageKey);
      } else {
        localStorage.setItem(storageKey, stored);
      }
      document.documentElement.className = classes;
      document.documentElement.style.colorScheme = colorScheme;
    };
  },
} satisfies Meta<typeof ThemeSwitch>;

export default meta;
type Story = StoryObj<typeof meta>;

export const OpenMenu: Story = {
  async play({ canvasElement }) {
    await userEvent.click(within(canvasElement).getByRole("button"));
    const menu = await within(canvasElement.ownerDocument.body).findByRole("menu");
    await expect(within(menu).getAllByRole("menuitem")).toHaveLength(3);
  },
};

export const SelectDark: Story = {
  async play({ canvasElement }) {
    const trigger = within(canvasElement).getByRole("button");
    await userEvent.click(trigger);
    const menu = await within(canvasElement.ownerDocument.body).findByRole("menu");
    await userEvent.click(within(menu).getByRole("menuitem", { name: messages.dark() }));
    await waitFor(() => expect(document.documentElement).toHaveClass("dark"));
    await expect(localStorage.getItem(storageKey)).toBe("dark");
    await waitFor(() => expect(menu).not.toBeInTheDocument());
    await waitFor(() => expect(trigger).toHaveFocus());
  },
};
