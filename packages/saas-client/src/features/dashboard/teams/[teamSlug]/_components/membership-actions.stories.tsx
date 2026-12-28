/** @aiPurpose Exercise real member removal and invitation revocation without destructive external effects. */
import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, mocked, userEvent, waitFor, within } from "storybook/test";
import { Toaster, toast } from "sonner";
import { removeTeamMemberAction, revokeTeamInvitationAction } from "@xsaas/app/generated/browser/teams.ts";
import { DEFAULT_LOCALE, isKnownLocale } from "@xsaas/app/config/i18n/config.ts";
import { getMessages } from "@xsaas/i18n/translator.ts";
import { clientCommonMessages, clientDashboardTeamsMessages } from "@xsaas/app/generated/i18n/messages.ts";
import { RemoveMemberButton } from "@xsaas/saas-client/features/dashboard/teams/[teamSlug]/_components/remove-member-button.tsx";
import { RevokeInvitationButton } from "@xsaas/saas-client/features/dashboard/teams/[teamSlug]/_components/revoke-invitation-button.tsx";

const meta = {
  title: "Workspace/Teams/Membership actions",
  component: RemoveMemberButton,
  subcomponents: { RevokeInvitationButton },
  args: { teamId: "team-fixture", userId: "member-fixture", memberName: "Morgan Rivera" },
  decorators: [(Story) => <><Story /><Toaster /></>],
  loaders: [async ({ globals }) => {
    const locale = isKnownLocale(globals.locale) ? globals.locale : DEFAULT_LOCALE;
    const [teams, common] = await Promise.all([getMessages({ locale, module: clientDashboardTeamsMessages }), getMessages({ locale, module: clientCommonMessages })]);
    return { teams, common };
  }],
  beforeEach() {
    mocked(removeTeamMemberAction).mockReset().mockResolvedValue({ data: { success: true } });
    mocked(revokeTeamInvitationAction).mockReset().mockResolvedValue({ data: { success: true } });
    return () => toast.dismiss();
  },
  parameters: { docs: { description: { component: "Authorized team managers confirm a named member removal or an email invitation revocation. Protected members expose a keyboard-reachable explanation. Generated Actions are mocked at the host boundary; no membership, email or credential is changed." } } },
} satisfies Meta<typeof RemoveMemberButton>;

export default meta;
type Story = StoryObj<typeof meta>;

export const CancelRemoval: Story = {
  async play({ canvasElement, loaded }) {
    const canvas = within(canvasElement);
    const body = within(canvasElement.ownerDocument.body);
    const trigger = canvas.getByRole("button", { name: loaded.teams.removeMember() });
    await userEvent.tab();
    await expect(trigger).toHaveFocus();
    await userEvent.keyboard("{Enter}");
    const dialog = await body.findByRole("dialog", { name: loaded.teams.removeMemberTitle() });
    await expect(dialog).toHaveTextContent("Morgan Rivera");
    await userEvent.click(within(dialog).getByRole("button", { name: loaded.common.cancel() }));
    await waitFor(() => expect(trigger).toHaveFocus());
    await expect(removeTeamMemberAction).not.toHaveBeenCalled();
  },
};

export const ConfirmRemoval: Story = {
  async play({ args, canvasElement, loaded }) {
    const body = within(canvasElement.ownerDocument.body);
    await userEvent.click(within(canvasElement).getByRole("button", { name: loaded.teams.removeMember() }));
    const dialog = await body.findByRole("dialog");
    await userEvent.click(within(dialog).getByRole("button", { name: loaded.teams.removeMember() }));
    await waitFor(() => expect(removeTeamMemberAction).toHaveBeenCalledWith({ params: { teamId: args.teamId, userId: args.userId } }));
    await waitFor(() => expect(body.queryByRole("dialog")).not.toBeInTheDocument());
  },
};

export const ProtectedMember: Story = {
  args: { isDisabled: true },
  async play({ canvasElement, loaded }) {
    const body = within(canvasElement.ownerDocument.body);
    const trigger = within(canvasElement).getByRole("button", { name: loaded.teams.cannotRemoveMember() });
    await expect(trigger).toHaveAttribute("aria-disabled", "true");
    await userEvent.tab();
    await expect(trigger).toHaveFocus();
    const tooltip = await body.findByRole("tooltip");
    await waitFor(() => expect(tooltip).toBeVisible());
    await expect(tooltip).toHaveTextContent(loaded.teams.cannotRemoveTooltip());
    await expect(trigger).toHaveAccessibleDescription(loaded.teams.cannotRemoveTooltip());
    await userEvent.keyboard("{Enter} ");
    await expect(trigger).toHaveAttribute("aria-disabled", "true");
    await expect(removeTeamMemberAction).not.toHaveBeenCalled();
  },
};

export const RevokeInvitation: Story = {
  render: () => <RevokeInvitationButton teamId="team-fixture" invitationId="invitation-fixture" email="invitee@example.com" />,
  async play({ canvasElement, loaded }) {
    const body = within(canvasElement.ownerDocument.body);
    await userEvent.click(within(canvasElement).getByRole("button"));
    const dialog = await body.findByRole("dialog", { name: loaded.teams.revokeInvitationTitle() });
    await expect(dialog).toHaveTextContent("invitee@example.com");
    await userEvent.click(within(dialog).getByRole("button", { name: loaded.teams.revokeInvitation() }));
    await waitFor(() => expect(revokeTeamInvitationAction).toHaveBeenCalledWith({ params: { teamId: "team-fixture", invitationId: "invitation-fixture" } }));
    await waitFor(() => expect(body.queryByRole("dialog")).not.toBeInTheDocument());
  },
};
