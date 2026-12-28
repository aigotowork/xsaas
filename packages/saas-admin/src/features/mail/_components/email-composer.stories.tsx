/** @aiPurpose Exercise mail admission, uncertain submission and request recovery without dispatching mail. */
import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, userEvent, waitFor, within } from "storybook/test";
import { DEFAULT_LOCALE } from "@xsaas/app/config/i18n/config.ts";
import { getMessages } from "@xsaas/i18n/translator.ts";
import { clientAdminMailOutboundMessages } from "@xsaas/app/generated/i18n/messages.ts";
import type { EmailReceipt } from "@xsaas/saas-server/modules/email/index.ts";
import { EmailComposer } from "./email-composer";
import { adminScene } from "../../_components/scenarios/admin-scene.preview.tsx";
import { adminFindMailRequestAction, sendEmailAction } from "../../_components/scenarios/admin-actions.preview.ts";
import { sceneUserId } from "../../_components/scenarios/admin-data.fixture.ts";

const t = await getMessages({ locale: DEFAULT_LOCALE, module: clientAdminMailOutboundMessages });
const storageKey = `mail-draft:scene-operator:${sceneUserId}`;
const receipt: EmailReceipt = { messageId: "scene-message", conversationId: null, acceptedAt: "2030-06-15T12:00:00Z", submission: "accepted", delivery: "unobserved", queue: "pending", providerMessageId: null, failureCode: null };
const meta = {
  title: "Admin/Communications/Mail composer",
  component: EmailComposer, decorators: [adminScene], globals: { locale: DEFAULT_LOCALE },
  args: { actorUserId: "scene-operator", userId: sceneUserId, subject: "Account review" },
  beforeEach() { sessionStorage.removeItem(storageKey); return () => sessionStorage.removeItem(storageKey); },
  parameters: { docs: { description: { component: "The production composer retains its RHF schema, draft storage and acceptance/recovery model. Generated Actions are typed fixtures; this never dispatches mail. Session storage is cleared for the exact fixture identity." } } },
} satisfies Meta<typeof EmailComposer>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Draft: Story = {};
export const QueueAdmission: Story = {
  beforeEach() { sendEmailAction.mockResolvedValue({ data: { disposition: "created", receipt } }); },
  async play({ canvasElement }) {
    const canvas = within(canvasElement);
    await waitFor(() => expect(canvas.getByRole("textbox", { name: t.text() })).toBeEnabled());
    await userEvent.type(canvas.getByRole("textbox", { name: t.text() }), "Your account review is complete.");
    await userEvent.click(canvas.getByRole("button", { name: t.send() }));
    await expect(await canvas.findByRole("status")).toHaveTextContent(t.accepted());
    await expect(canvas.getByRole("status")).toHaveTextContent(t.acceptanceNotice());
    await expect(sendEmailAction).toHaveBeenCalledWith(expect.objectContaining({ recipient: { kind: "user", userId: sceneUserId } }));
  },
};
export const UnknownSubmission: Story = {
  beforeEach() { sendEmailAction.mockResolvedValue({ data: { disposition: "created", receipt: { ...receipt, submission: "unknown" } } }); },
  async play({ canvasElement }) {
    const canvas = within(canvasElement);
    await waitFor(() => expect(canvas.getByRole("textbox", { name: t.text() })).toBeEnabled());
    await userEvent.type(canvas.getByRole("textbox", { name: t.text() }), "Review the recorded result before retrying.");
    await userEvent.click(canvas.getByRole("button", { name: t.send() }));
    await expect(await canvas.findByRole("status")).toHaveTextContent(t.unknown());
    await expect(canvas.queryByRole("button", { name: t.send() })).not.toBeInTheDocument();
  },
};
export const RecoverExistingRequest: Story = {
  beforeEach() { adminFindMailRequestAction.mockResolvedValue({ data: { state: "found", receipt } }); },
  async play({ canvasElement }) {
    const canvas = within(canvasElement);
    await waitFor(() => expect(canvas.getByRole("button", { name: t.recover() })).toBeEnabled());
    await userEvent.click(canvas.getByRole("button", { name: t.recover() }));
    await expect(await canvas.findByRole("status")).toHaveTextContent(receipt.messageId);
    await expect(sendEmailAction).not.toHaveBeenCalled();
  },
};
export const RecoveryNotFound: Story = {
  beforeEach() { adminFindMailRequestAction.mockResolvedValue({ data: { state: "not-found" } }); },
  async play({ canvasElement }) {
    const canvas = within(canvasElement);
    await waitFor(() => expect(canvas.getByRole("button", { name: t.recover() })).toBeEnabled());
    await userEvent.click(canvas.getByRole("button", { name: t.recover() }));
    await expect(await canvas.findByRole("status")).toHaveTextContent(t.notConfirmed());
  },
};
