/** @aiPurpose Exercise real suspension confirmation, notice availability and retained feedback without revoking access. */
import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, userEvent, waitFor, within } from "storybook/test";
import { DEFAULT_LOCALE } from "@xsaas/app/config/i18n/config.ts";
import { getMessages } from "@xsaas/i18n/translator.ts";
import { clientAdminUsersMessages } from "@xsaas/app/generated/i18n/messages.ts";
import { UserAccessActions } from "./user-access-actions";
import { BanUserDialog } from "./ban-user-dialog";
import { UnbanUserDialog } from "./unban-user-dialog";
import { BanDecisionFields } from "./ban-decision-fields";
import { UserBanSection } from "./user-ban-section";
import { browserActionClient } from "../../scenarios/admin-runtime.preview.ts";
import { banUserAction, unbanUserAction } from "../../scenarios/admin-actions.preview.ts";
import { adminScene } from "../../scenarios/admin-scene.preview.tsx";
import { sceneDate, sceneUser } from "../../scenarios/admin-data.fixture.ts";

const t = await getMessages({ locale: DEFAULT_LOCALE, module: clientAdminUsersMessages });
const meta = {
  title: "Admin/Identity/Access decisions",
  component: UserAccessActions,
  subcomponents: { BanUserDialog, UnbanUserDialog, BanDecisionFields, UserBanSection },
  decorators: [adminScene], globals: { locale: DEFAULT_LOCALE },
  args: { userId: sceneUser.id, email: sceneUser.email, isBanned: false, cancelledSubscriptionCount: 0, impactSummary: null },
  parameters: { docs: { description: { component: "The real ban/unban schemas, confirmation, separate internal/customer reasons and persistent result are exercised. Native read factories and generated mutation Actions are isolated; no auth, email or billing effect is possible." } } },
} satisfies Meta<typeof UserAccessActions>;
export default meta;
type Story = StoryObj<typeof meta>;

export const BanWithConfirmation: Story = {
  beforeEach() {
    banUserAction.mockResolvedValue({ data: { userId: sceneUser.id, email: sceneUser.email, bannedAt: sceneDate, alreadyBanned: false, noticeOutcome: "queued", revokedApiKeyCount: 2, revokedGrantCount: 1, revokedInvitationCount: 0, cancelledSubscriptionCount: 0, subscriptionCancellationFailedCount: 0 } });
  },
  async play({ canvasElement }) {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole("button", { name: t.banTitle() }));
    const dialog = await within(document.body).findByRole("dialog");
    const confirm = within(dialog).getByRole("button", { name: t.banConfirm() });
    await expect(confirm).toBeDisabled();
    await userEvent.type(within(dialog).getByRole("textbox", { name: t.internalReason() }), "Reviewed repeated abuse");
    const textboxes = within(dialog).getAllByRole("textbox");
    await userEvent.type(textboxes[textboxes.length - 1], sceneUser.email);
    await userEvent.click(confirm);
    await waitFor(() => expect(banUserAction).toHaveBeenCalledWith(expect.objectContaining({ userId: sceneUser.id, internalReason: "Reviewed repeated abuse", sendEmail: true, alsoBlockEmail: false })));
    await waitFor(() => expect(within(document.body).queryByRole("dialog")).not.toBeInTheDocument());
    await expect(canvas.getByRole("alert")).toBeVisible();
  },
};
export const MissingNoticeAddress: Story = {
  args: { email: null },
  async play({ canvasElement }) {
    await userEvent.click(within(canvasElement).getByRole("button", { name: t.banTitle() }));
    const dialog = await within(document.body).findByRole("dialog");
    await expect(within(dialog).getByRole("checkbox", { name: t.banSendEmail() })).toBeDisabled();
    await expect(within(dialog).getByRole("textbox", { name: t.externalReason() })).toBeDisabled();
    await expect(within(dialog).getByRole("checkbox", { name: t.alsoBlockEmail() })).toBeDisabled();
  },
};
export const UnbanRetainsConsequences: Story = {
  args: { isBanned: true, cancelledSubscriptionCount: 2 },
  beforeEach() { unbanUserAction.mockResolvedValue({ data: { userId: sceneUser.id, wasNotBanned: false, cancelledSubscriptionCount: 2, noticeOutcome: "queued" } }); },
  async play({ canvasElement }) {
    await userEvent.click(within(canvasElement).getByRole("button", { name: t.unbanTitle() }));
    const dialog = await within(document.body).findByRole("dialog");
    await expect(dialog).toHaveTextContent(t.unbanApiKeys());
    await expect(dialog).toHaveTextContent(t.unbanSubscriptions({ count: 2 }));
    await userEvent.type(within(dialog).getByRole("textbox", { name: t.internalReason() }), "Appeal reviewed and accepted");
    await userEvent.click(within(dialog).getByRole("button", { name: t.unbanTitle() }));
    await waitFor(() => expect(within(document.body).queryByRole("dialog")).not.toBeInTheDocument());
    await expect(within(canvasElement).getByRole("alert")).toBeVisible();
  },
};
export const UnbanRefused: Story = {
  args: { isBanned: true },
  beforeEach() { unbanUserAction.mockResolvedValue({ serverError: { code: "FORBIDDEN", message: t.unbanError() } }); },
  async play({ canvasElement }) {
    await userEvent.click(within(canvasElement).getByRole("button", { name: t.unbanTitle() }));
    const dialog = await within(document.body).findByRole("dialog");
    await userEvent.type(within(dialog).getByRole("textbox", { name: t.internalReason() }), "Appeal reviewed");
    await userEvent.click(within(dialog).getByRole("button", { name: t.unbanTitle() }));
    await expect(await within(dialog).findByText(t.unbanError())).toBeVisible();
  },
};
export const AdministratorGuard: Story = {
  beforeEach() {
    browserActionClient.getAdminUserBanState.mockResolvedValue({ impact: { userId: sceneUser.id, email: sceneUser.email, isAdmin: true, isBanned: false, apiKeyCount: 0, connectedAppCount: 0, pendingInvitationCount: 0, ownedTeams: [], memberOnlyTeams: [] }, events: [] });
  },
  render: () => <UserBanSection userId={sceneUser.id} />,
  async play({ canvasElement }) {
    await expect(await within(canvasElement).findByRole("alert")).toBeVisible();
    await expect(within(canvasElement).queryByRole("button", { name: t.banTitle() })).not.toBeInTheDocument();
  },
};
