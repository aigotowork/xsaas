/** @aiPurpose Demonstrate mounted relative dates with a fixed clock and enabled catalog locales. */
import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, waitFor, within } from "storybook/test";
import { DEFAULT_LOCALE, LOCALE_DESCRIPTORS, isKnownLocale } from "@xsaas/app/config/i18n/config.ts";
import { ClientRelativeTime } from "./client-relative-time";

const NOW = Date.parse("2026-01-15T12:00:00Z");
const UPDATED = "2026-01-13T12:00:00.000Z";
const meta = {
  title: "Shared components/Relative time",
  component: ClientRelativeTime,
  args: { value: UPDATED, locale: DEFAULT_LOCALE },
  render: (args, { globals }) => (
    <p className="p-4">Updated <ClientRelativeTime {...args} locale={isKnownLocale(globals.locale) ? globals.locale : DEFAULT_LOCALE} /></p>
  ),
  parameters: { docs: { description: { component: "A fixed timestamp and Date.now adapter keep the mounted relative output repeatable. The locale toolbar supplies an enabled locale. This browser scene checks the mounted time element; SSR absolute output and hydration across a time boundary need the application host." } } },
  beforeEach() {
    const now = Date.now;
    Date.now = () => NOW;
    return () => { Date.now = now; };
  },
} satisfies Meta<typeof ClientRelativeTime>;

export default meta;
type Story = StoryObj<typeof meta>;

/** @aiPurpose Verify language-sensitive relative content and its machine-readable instant. @aiUsage Change locale using the shared toolbar; the clock is restored on teardown. */
export const Mounted: Story = {
  async play({ canvasElement, globals }) {
    const locale = isKnownLocale(globals.locale) ? globals.locale : DEFAULT_LOCALE;
    const expected = new Intl.RelativeTimeFormat(LOCALE_DESCRIPTORS[locale].intlLocale, { numeric: "always" }).format(-2, "day");
    await waitFor(() => expect(within(canvasElement).getByText(expected)).toHaveAttribute("datetime", UPDATED));
  },
};

/** @aiPurpose Exercise a second enabled locale without introducing a separate provider. @aiUsage Uses Spanish catalog and date formatting under the normal shared host. */
export const Spanish: Story = { ...Mounted, globals: { locale: "es" } };
