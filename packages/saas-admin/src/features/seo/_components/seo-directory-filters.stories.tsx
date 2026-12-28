/** @aiPurpose Exercise the actual bounded directory form and its normalized filter submission. */
import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, fn, userEvent, waitFor, within } from "storybook/test";
import { DEFAULT_LOCALE, isKnownLocale } from "@xsaas/app/config/i18n/config.ts";
import { clientAdminSeoMessages } from "@xsaas/app/generated/i18n/messages.ts";
import { getMessages } from "@xsaas/i18n/translator.ts";
import { adminSeoQuerySchema } from "@xsaas/saas-server/modules/seo/schemas/admin-seo-query.schema.ts";
import { SeoDirectoryFilters } from "./seo-directory-filters";
import { withSeoConsole } from "./seo-console.preview.tsx";

const meta = {
  title: "Admin/SEO/Directory filters",
  component: SeoDirectoryFilters,
  decorators: [withSeoConsole],
  args: { query: adminSeoQuerySchema.parse({}), sources: ["scenario-docs"], collections: ["guides"], onApply: fn(), onReset: fn() },
  parameters: { docs: { description: { component: "Draft filters submit together through the production schema. Callbacks are spies; this scenario does not navigate or query a provider." } } },
} satisfies Meta<typeof SeoDirectoryFilters>;

export default meta;
type Story = StoryObj<typeof meta>;

export const ApplySearch: Story = {
  async play({ canvasElement, args, globals }) {
    const t = await getMessages({ locale: isKnownLocale(globals.locale) ? globals.locale : DEFAULT_LOCALE, module: clientAdminSeoMessages });
    const canvas = within(canvasElement);
    await userEvent.type(canvas.getByRole("textbox"), "  publishing  ");
    await userEvent.click(canvas.getByRole("button", { name: t.apply() }));
    await waitFor(() => expect(args.onApply).toHaveBeenCalledWith(expect.objectContaining({ q: "publishing" })));
  },
};

export const ExistingDraft: Story = {
  args: { query: adminSeoQuerySchema.parse({ q: "publishing", sourceId: "scenario-docs", publication: "draft" }) },
  globals: { theme: "dark" },
  async play({ canvasElement, args, globals }) {
    const t = await getMessages({ locale: isKnownLocale(globals.locale) ? globals.locale : DEFAULT_LOCALE, module: clientAdminSeoMessages });
    const canvas = within(canvasElement);
    await expect(canvas.getByRole("textbox")).toHaveValue("publishing");
    await userEvent.click(canvas.getByRole("button", { name: t.reset() }));
    await expect(args.onReset).toHaveBeenCalledOnce();
  },
};
