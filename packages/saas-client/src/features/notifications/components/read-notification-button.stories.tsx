/** @aiPurpose Verify notification read-before-navigation and recoverable failure using controlled Action responses. */
import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { getRouter } from "@storybook/nextjs-vite/navigation.mock";
import { expect, mocked, userEvent, waitFor, within } from "storybook/test";
import { Toaster, toast } from "sonner";
import { markNotificationReadAction } from "@xsaas/app/generated/browser/notifications.ts";
import { DEFAULT_LOCALE, isKnownLocale } from "@xsaas/app/config/i18n/config.ts";
import { clientNotificationsMessages } from "@xsaas/app/generated/i18n/messages.ts";
import { getMessages } from "@xsaas/i18n/translator.ts";
import { ReadNotificationButton } from "@xsaas/saas-client/features/notifications/components/read-notification-button.tsx";

const meta = {
  title: "Workspace/Notifications/Read receipt",
  component: ReadNotificationButton,
  args: { notificationId: "notification-fixture" },
  decorators: [(Story) => <><Story /><Toaster /></>],
  loaders: [async ({ globals }) => {
    const locale = isKnownLocale(globals.locale) ? globals.locale : DEFAULT_LOCALE;
    return { notifications: await getMessages({ locale, module: clientNotificationsMessages }) };
  }],
  beforeEach() {
    return () => toast.dismiss();
  },
  parameters: { docs: { description: { component: "An unread notification explicitly saves its receipt before refreshing or visiting a service-validated target. A refused write cannot navigate. The generated Action and framework router are controlled; receipt persistence and target authorization remain service responsibilities." } } },
} satisfies Meta<typeof ReadNotificationButton>;

export default meta;
type Story = StoryObj<typeof meta>;

export const MarkRead: Story = {
  beforeEach() {
    mocked(markNotificationReadAction).mockResolvedValue({ data: { readAt: "2026-01-01T00:00:00.000Z" } });
  },
  async play({ args, canvasElement, loaded }) {
    await userEvent.click(within(canvasElement).getByRole("button", { name: loaded.notifications.markRead() }));
    await waitFor(() => expect(getRouter().refresh).toHaveBeenCalledTimes(1));
    await expect(markNotificationReadAction).toHaveBeenCalledWith({ notificationId: args.notificationId });
    await expect(getRouter().push).not.toHaveBeenCalled();
  },
};

export const HostDefaultRefusesUnconfiguredWrites: Story = {
  args: { target: "/dashboard" },
  async play({ canvasElement, loaded }) {
    await expect(markNotificationReadAction).not.toHaveBeenCalled();
    await userEvent.click(within(canvasElement).getByRole("button", { name: loaded.notifications.openTarget() }));
    await waitFor(() => expect(markNotificationReadAction).toHaveBeenCalledTimes(1));
    await expect(mocked(markNotificationReadAction).mock.results[0].value).resolves.toMatchObject({ serverError: { code: "SCENARIO_REFUSAL" } });
    await waitFor(() => expect(within(canvasElement).getByRole("button")).toBeEnabled());
    await expect(getRouter().push).not.toHaveBeenCalled();
    await expect(getRouter().refresh).not.toHaveBeenCalled();
  },
};

export const PendingBeforeVisit: Story = {
  args: { target: "/dashboard" },
  async play({ canvasElement, loaded }) {
    const request = Promise.withResolvers<Awaited<ReturnType<typeof markNotificationReadAction>>>();
    mocked(markNotificationReadAction).mockReturnValueOnce(request.promise);
    const button = within(canvasElement).getByRole("button", { name: loaded.notifications.openTarget() });
    try {
      await userEvent.click(button);
      await waitFor(() => expect(button).toBeDisabled());
      await expect(getRouter().push).not.toHaveBeenCalled();
    } finally {
      request.resolve({ data: { readAt: "2026-01-01T00:00:00.000Z" } });
    }
    await waitFor(() => expect(getRouter().push).toHaveBeenCalledTimes(1));
    await expect(getRouter().refresh).toHaveBeenCalledTimes(1);
  },
};

export const RefusedWrite: Story = {
  args: { target: "/dashboard" },
  async play({ canvasElement, loaded }) {
    mocked(markNotificationReadAction).mockResolvedValueOnce({ serverError: { code: "SERVICE_UNAVAILABLE", message: loaded.notifications.failure() } });
    const button = within(canvasElement).getByRole("button", { name: loaded.notifications.openTarget() });
    await userEvent.click(button);
    await waitFor(() => expect(within(canvasElement.ownerDocument.body).getByText(loaded.notifications.failure())).toBeVisible());
    await expect(button).toBeEnabled();
    await expect(getRouter().push).not.toHaveBeenCalled();
    await expect(getRouter().refresh).not.toHaveBeenCalled();
  },
};
