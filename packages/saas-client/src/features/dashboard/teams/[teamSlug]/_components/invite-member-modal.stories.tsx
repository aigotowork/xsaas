/** @aiPurpose Exercise real invitation validation, refusal, retry and success with controlled Action outcomes. */
import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, fn, mocked, userEvent, waitFor, within } from "storybook/test";
import { Toaster, toast } from "sonner";
import { createTeamInvitationAction } from "@xsaas/app/generated/browser/teams.ts";
import { Button } from "@xsaas/ui/components/actions/button.tsx";
import { DEFAULT_LOCALE, isKnownLocale } from "@xsaas/app/config/i18n/config.ts";
import { clientDashboardTeamsMessages } from "@xsaas/app/generated/i18n/messages.ts";
import { getMessages } from "@xsaas/i18n/translator.ts";
import { InviteMemberModal } from "@xsaas/saas-client/features/dashboard/teams/[teamSlug]/_components/invite-member-modal.tsx";

const meta = {
  title: "Workspace/Teams/Invite member",
  component: InviteMemberModal,
  args: { teamId: "team-fixture", trigger: <Button />, onInviteSuccess: fn() },
  loaders: [async ({ globals }) => {
    const locale = isKnownLocale(globals.locale) ? globals.locale : DEFAULT_LOCALE;
    return { teams: await getMessages({ locale, module: clientDashboardTeamsMessages }) };
  }],
  render: (args, { loaded }) => <InviteMemberModal {...args} trigger={<Button>{loaded.teams.sendInvitation()}</Button>} />,
  decorators: [(Story) => <><Story /><Toaster /></>],
  beforeEach() {
    mocked(createTeamInvitationAction).mockReset().mockResolvedValue({ data: { success: true } });
    return () => toast.dismiss();
  },
  parameters: { docs: { description: { component: "A manager invites one email address with the production membership schema and default member role. Server refusals keep the draft for retry; success resets it, refreshes, calls the supplied callback and closes after the existing delay. Action responses are simulated; no email or membership is created." } } },
} satisfies Meta<typeof InviteMemberModal>;

export default meta;
type Story = StoryObj<typeof meta>;

export const RequiredEmail: Story = {
  async play({ canvasElement, loaded }) {
    const body = within(canvasElement.ownerDocument.body);
    await userEvent.click(within(canvasElement).getByRole("button"));
    const dialog = await body.findByRole("dialog");
    const email = within(dialog).getByRole("textbox", { name: loaded.teams.inviteEmailLabel() });
    await userEvent.click(within(dialog).getByRole("button", { name: loaded.teams.sendInvitation() }));
    await waitFor(() => expect(email).toHaveAttribute("aria-invalid", "true"));
    await expect(email).toHaveAccessibleDescription();
    await expect(createTeamInvitationAction).not.toHaveBeenCalled();
  },
};

export const RefusedThenRetried: Story = {
  async play({ args, canvasElement, loaded }) {
    mocked(createTeamInvitationAction).mockResolvedValueOnce({ serverError: { code: "SERVICE_UNAVAILABLE", message: loaded.teams.toastInviteError() } });
    const body = within(canvasElement.ownerDocument.body);
    await userEvent.click(within(canvasElement).getByRole("button"));
    const dialog = await body.findByRole("dialog");
    const email = within(dialog).getByRole("textbox", { name: loaded.teams.inviteEmailLabel() });
    await userEvent.type(email, "invitee@example.com");
    const submit = within(dialog).getByRole("button", { name: loaded.teams.sendInvitation() });
    await userEvent.click(submit);
    await waitFor(() => expect(body.getByText(loaded.teams.toastInviteError())).toBeVisible());
    await expect(email).toHaveValue("invitee@example.com");
    await waitFor(() => expect(submit).toBeEnabled());
    await userEvent.click(submit);
    await waitFor(() => expect(args.onInviteSuccess).toHaveBeenCalledTimes(1));
    await expect(createTeamInvitationAction).toHaveBeenLastCalledWith({ params: { teamId: args.teamId }, body: { email: "invitee@example.com", roleId: "member", isSystemRole: true } });
    await waitFor(() => expect(body.queryByRole("dialog")).not.toBeInTheDocument(), { timeout: 3000 });
  },
};

export const RetainedRefusal: Story = {
  globals: { theme: "dark" },
  async play({ canvasElement, loaded }) {
    mocked(createTeamInvitationAction).mockResolvedValue({ serverError: { code: "SERVICE_UNAVAILABLE", message: loaded.teams.toastInviteError() } });
    const body = within(canvasElement.ownerDocument.body);
    await userEvent.click(within(canvasElement).getByRole("button"));
    const dialog = await body.findByRole("dialog");
    const email = within(dialog).getByRole("textbox");
    await userEvent.type(email, "invitee@example.com");
    await userEvent.click(within(dialog).getByRole("button", { name: loaded.teams.sendInvitation() }));
    await waitFor(() => expect(body.getByText(loaded.teams.toastInviteError())).toBeVisible());
    await expect(email).toHaveValue("invitee@example.com");
    await expect(dialog).toBeVisible();
  },
};

export const PendingInvitation: Story = {
  async play({ canvasElement, loaded }) {
    const request = Promise.withResolvers<Awaited<ReturnType<typeof createTeamInvitationAction>>>();
    mocked(createTeamInvitationAction).mockReturnValueOnce(request.promise);
    const body = within(canvasElement.ownerDocument.body);
    await userEvent.click(within(canvasElement).getByRole("button"));
    const dialog = await body.findByRole("dialog");
    const email = within(dialog).getByRole("textbox");
    await userEvent.type(email, "invitee@example.com");
    const submit = within(dialog).getByRole("button", { name: loaded.teams.sendInvitation() });
    try {
      await userEvent.click(submit);
      await waitFor(() => expect(submit).toBeDisabled());
      await expect(email).toBeDisabled();
      await expect(createTeamInvitationAction).toHaveBeenCalledTimes(1);
    } finally {
      request.resolve({ serverError: { code: "SERVICE_UNAVAILABLE", message: loaded.teams.toastInviteError() } });
    }
    await waitFor(() => expect(submit).toBeEnabled());
    await expect(email).toHaveValue("invitee@example.com");
  },
};
