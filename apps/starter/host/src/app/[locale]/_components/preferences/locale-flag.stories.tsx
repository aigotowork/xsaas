/** @aiPurpose Show decorative locale marks paired with their authoritative readable labels. */
import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { LOCALES, LOCALE_LABELS } from "@xsaas/app/config/i18n/config.ts";
import { LocaleFlag } from "@xsaas/saas-client/features/shared/preferences/locale-flag.tsx";

const meta = {
  title: "Workspace/Preferences/Locale marks",
  component: LocaleFlag,
  args: { locale: LOCALES[0] },
  parameters: { docs: { description: { component: "Decorative locale marks accompany readable language names. The marks are hidden from assistive technology; this gallery uses configured labels and does not change locale or persist a preference." } } },
  render: () => <ul className="flex flex-col gap-3 p-6">{LOCALES.map((locale) => <li key={locale} className="flex items-center gap-2"><LocaleFlag locale={locale} />{LOCALE_LABELS[locale]}</li>)}</ul>,
} satisfies Meta<typeof LocaleFlag>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Languages: Story = {};
export const DarkLanguages: Story = { globals: { theme: "dark" } };
