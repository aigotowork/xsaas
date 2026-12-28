/** @aiPurpose Exercise recoverable section failures with boundary-reset and router-refresh retries. */
import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { getRouter } from "@storybook/nextjs-vite/navigation.mock";
import { expect, fn, userEvent, within } from "storybook/test";
import { DEFAULT_LOCALE, isKnownLocale } from "@xsaas/app/config/i18n/config.ts";
import { clientErrorsMessages } from "@xsaas/app/generated/i18n/messages.ts";
import { getMessages } from "@xsaas/i18n/translator.ts";
import { PageErrorState } from "@xsaas/saas-client/features/feedback/page-error-state.tsx";

const meta = {
  title: "Workspace/Feedback/Section error",
  component: PageErrorState,
  args: { message: "" },
  loaders: [async ({ globals }) => {
    const locale = isKnownLocale(globals.locale) ? globals.locale : DEFAULT_LOCALE;
    return { errors: await getMessages({ locale, module: clientErrorsMessages }) };
  }],
  render: (args, { loaded }) => <PageErrorState {...args} message={loaded.errors.unexpected()} />,
  parameters: { docs: { description: { component: "A failed server section keeps its localized message and an explicit retry action. A supplied callback resets its boundary; otherwise retry refreshes the framework route. Router effects are Storybook spies; no server request runs." } } },
} satisfies Meta<typeof PageErrorState>;

export default meta;
type Story = StoryObj<typeof meta>;

export const BoundaryReset: Story = {
  args: { onRetry: fn() },
  async play({ args, canvasElement, loaded }) {
    const retry = within(canvasElement).getByRole("button", { name: loaded.errors.retry() });
    await userEvent.tab();
    await expect(retry).toHaveFocus();
    await userEvent.keyboard("{Enter}");
    await expect(args.onRetry).toHaveBeenCalledTimes(1);
    await expect(retry).toBeEnabled();
  },
};

export const RefreshRoute: Story = {
  globals: { theme: "dark" },
  async play({ canvasElement, loaded }) {
    await userEvent.click(within(canvasElement).getByRole("button", { name: loaded.errors.retry() }));
    await expect(getRouter().refresh).toHaveBeenCalledTimes(1);
  },
};
