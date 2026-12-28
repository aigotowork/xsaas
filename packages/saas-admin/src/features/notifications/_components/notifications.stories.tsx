/** @aiPurpose Exercise immutable notification facts, recipient preview, capacity refusal and response recovery. */
import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, userEvent, waitFor, within } from "storybook/test";
import { DEFAULT_LOCALE } from "@xsaas/app/config/i18n/config.ts";
import { getMessages } from "@xsaas/i18n/translator.ts";
import { clientNotificationsMessages } from "@xsaas/app/generated/i18n/messages.ts";
import type { AdminNotification, NotificationCommand } from "@xsaas/saas-server/modules/notifications/index.ts";
import { NotificationComposer } from "./notification-composer";
import { NotificationDetail } from "./notification-detail";
import { NotificationRecords } from "./notification-records";
import { adminScene } from "../../_components/scenarios/admin-scene.preview.tsx";
import { adminFindNotificationByRequestAction, adminPreviewNotificationRecipientsAction, adminSendNotificationAction } from "../../_components/scenarios/admin-actions.preview.ts";
import { sceneUserId } from "../../_components/scenarios/admin-data.fixture.ts";

const t = await getMessages({ locale: DEFAULT_LOCALE, module: clientNotificationsMessages });
const storageKey = "scene-notification-draft";
const command: NotificationCommand = { requestKey: "scene-notification-request", requestedAt: "2030-06-15T12:00:00Z", recipients: { type: "user", userId: sceneUserId }, category: "account", content: { sourceLocale: DEFAULT_LOCALE, variants: [{ locale: DEFAULT_LOCALE, title: "Account review", body: "Your account review is complete.\nNo reply is required." }] } };
const publication = { notificationId: "scene-notification", status: "completed" as const, publishedAt: command.requestedAt, expiresAt: "2030-07-15T12:00:00Z", recipientCount: 1 };
const notification: AdminNotification = { ...command, ...publication, explicitExpiresAt: null, sourceNamespace: "admin", actorUserId: "scene-operator", feedbackId: null, contactId: null };
const meta = {
  title: "Admin/Communications/Notifications", component: NotificationComposer,
  subcomponents: { NotificationDetail, NotificationRecords },
  decorators: [adminScene], globals: { locale: DEFAULT_LOCALE },
  args: { initialCommand: command, fixedUserId: sceneUserId, storageKey },
  beforeEach() { sessionStorage.removeItem(storageKey); return () => sessionStorage.removeItem(storageKey); },
  parameters: { docs: { description: { component: "The real composer owns recipient preview, stable request recovery and immutable publication feedback. Generated Actions are native typed fixtures. No user receives a notification. Exact fixture storage is cleared on exit." } } },
} satisfies Meta<typeof NotificationComposer>;
export default meta;
type Story = StoryObj<typeof meta>;

export const PreviewThenPublish: Story = {
  beforeEach() {
    adminPreviewNotificationRecipientsAction.mockResolvedValue({ data: { observedAt: command.requestedAt, eligibleCount: 1, countIsLowerBound: false, capacityExceeded: false } });
    adminSendNotificationAction.mockResolvedValue({ data: publication });
  },
  async play({ canvasElement }) {
    const canvas = within(canvasElement);
    await waitFor(() => expect(canvas.getByRole("button", { name: t.preview() })).toBeEnabled());
    await expect(canvas.getByRole("button", { name: t.publish() })).toBeDisabled();
    await userEvent.click(canvas.getByRole("button", { name: t.preview() }));
    await waitFor(() => expect(canvas.getByRole("button", { name: t.publish() })).toBeEnabled());
    await userEvent.click(canvas.getByRole("button", { name: t.publish() }));
    await expect(await canvas.findByRole("status")).toHaveTextContent(t.published({ count: 1 }));
    await expect(adminSendNotificationAction).toHaveBeenCalledWith({ body: command });
  },
};
export const RecipientCapacityExceeded: Story = {
  beforeEach() { adminPreviewNotificationRecipientsAction.mockResolvedValue({ data: { observedAt: command.requestedAt, eligibleCount: 101, countIsLowerBound: true, capacityExceeded: true } }); },
  async play({ canvasElement }) {
    const canvas = within(canvasElement);
    await waitFor(() => expect(canvas.getByRole("button", { name: t.preview() })).toBeEnabled());
    await userEvent.click(canvas.getByRole("button", { name: t.preview() }));
    await expect(await canvas.findByRole("alert")).toHaveTextContent(t.capacityExceeded());
    await expect(canvas.getByRole("button", { name: t.publish() })).toBeDisabled();
    await expect(adminSendNotificationAction).not.toHaveBeenCalled();
  },
};
export const RecoverRetainedCommand: Story = {
  beforeEach() {
    sessionStorage.setItem(storageKey, JSON.stringify(command));
    adminFindNotificationByRequestAction.mockResolvedValue({ data: publication });
  },
  async play({ canvasElement }) {
    const canvas = within(canvasElement);
    await waitFor(() => expect(canvas.getByRole("button", { name: t.recover() })).toBeEnabled());
    await expect(canvas.getByRole("textbox", { name: t.notificationTitle() })).toBeDisabled();
    await userEvent.click(canvas.getByRole("button", { name: t.recover() }));
    await expect(await canvas.findByRole("status")).toHaveTextContent(t.published({ count: 1 }));
    await expect(adminFindNotificationByRequestAction).toHaveBeenCalledWith({ query: { requestKey: command.requestKey } });
    await expect(adminSendNotificationAction).not.toHaveBeenCalled();
  },
};
export const PublicationDetails: Story = { render: () => <NotificationDetail notification={notification} /> };
export const PublicationRecords: Story = {
  render: () => <NotificationRecords items={[notification]} fixedUserId={sceneUserId} nextCursor="scene-next" />,
  async play({ canvasElement }) {
    await expect(within(canvasElement).getByRole("link", { name: t.details() })).toHaveAttribute("href", expect.stringContaining(`userId=${sceneUserId}`));
  },
};
export const NoPublications: Story = { render: () => <NotificationRecords items={[]} nextCursor={null} />, globals: { theme: "dark", locale: "es" } };
