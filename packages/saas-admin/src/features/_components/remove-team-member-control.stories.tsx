/** @aiPurpose Exercise protected membership, retained failure, retry and dialog focus with a controlled callback. */
import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, fn, mocked, userEvent, waitFor, within } from "storybook/test";
import { SYSTEM_ROLES_ENUM } from "@xsaas/saas-server/modules/teams/policy/team-roles.ts";
import { DEFAULT_LOCALE } from "@xsaas/app/config/i18n/config.ts";
import { getMessages } from "@xsaas/i18n/translator.ts";
import { clientAdminTeamsMessages } from "@xsaas/app/generated/i18n/messages.ts";
import { RemoveTeamMemberControl } from "./remove-team-member-control";
import { adminScene } from "./scenarios/admin-scene.preview.tsx";

const t = await getMessages({ locale: DEFAULT_LOCALE, module: clientAdminTeamsMessages });
const meta = {
  title: "Admin/Workspaces/Member removal",
  component: RemoveTeamMemberControl,
  decorators: [adminScene],
  globals: { locale: DEFAULT_LOCALE },
  args: {
    member: { roleId: SYSTEM_ROLES_ENUM.MEMBER, isSystemRole: true }, kind: "shared",
    removeLabel: t.removeMember(), pendingLabel: t.removingMember(), title: t.removeMemberTitle(),
    description: t.removeMemberDescription({ user: "member@example.test", team: "Support" }),
    onRemove: fn<() => Promise<boolean>>(),
  },
  parameters: { docs: { description: { component: "The real guard and modal run here. Only the removal callback is replaced; no membership or billing service is called." } } },
} satisfies Meta<typeof RemoveTeamMemberControl>;
export default meta;
type Story = StoryObj<typeof meta>;

export const ConfirmAndRestoreFocus: Story = {
  beforeEach({ args }) {
    mocked(args.onRemove).mockResolvedValue(true);
  },
  async play({ canvasElement, args }) {
    const trigger = within(canvasElement).getByRole("button", { name: args.removeLabel });
    trigger.focus();
    await userEvent.keyboard("{Enter}");
    const dialog = await within(document.body).findByRole("dialog");
    await waitFor(() => expect(dialog).toContainElement(document.activeElement as HTMLElement));
    await userEvent.click(within(dialog).getByRole("button", { name: args.removeLabel }));
    await waitFor(() => expect(args.onRemove).toHaveBeenCalledOnce());
    await waitFor(() => expect(within(document.body).queryByRole("dialog")).not.toBeInTheDocument());
    await waitFor(() => expect(trigger).toHaveFocus());
  },
};

export const FailedThenRetried: Story = {
  args: { onRemove: fn<() => Promise<boolean>>() },
  beforeEach({ args }) {
    mocked(args.onRemove).mockResolvedValueOnce(false).mockResolvedValue(true);
  },
  async play({ canvasElement, args }) {
    await userEvent.click(within(canvasElement).getByRole("button", { name: args.removeLabel }));
    const dialog = await within(document.body).findByRole("dialog");
    await userEvent.click(within(dialog).getByRole("button", { name: args.removeLabel }));
    await expect(await within(dialog).findByRole("alert")).toHaveTextContent(t.toastRemoveMemberError());
    await expect(args.onRemove).toHaveBeenCalledOnce();
    await expect(mocked(args.onRemove).mock.settledResults).toEqual([{ type: "fulfilled", value: false }]);
    await waitFor(() => expect(within(dialog).getByRole("button", { name: args.removeLabel })).toBeEnabled());
    await userEvent.click(within(dialog).getByRole("button", { name: args.removeLabel }));
    await waitFor(() => expect(args.onRemove).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(mocked(args.onRemove).mock.settledResults).toEqual([
      { type: "fulfilled", value: false },
      { type: "fulfilled", value: true },
    ]));
    await waitFor(() => expect(within(document.body).queryByRole("dialog")).not.toBeInTheDocument());
  },
};

export const FailureRetained: Story = {
  args: { onRemove: fn<() => Promise<boolean>>() },
  beforeEach({ args }) {
    mocked(args.onRemove).mockRejectedValue(new Error("Fixture refusal"));
  },
  async play({ canvasElement, args }) {
    await userEvent.click(within(canvasElement).getByRole("button", { name: args.removeLabel }));
    const dialog = await within(document.body).findByRole("dialog");
    await userEvent.click(within(dialog).getByRole("button", { name: args.removeLabel }));
    await expect(await within(dialog).findByRole("alert")).toHaveTextContent(t.toastRemoveMemberError());
    await expect(mocked(args.onRemove).mock.settledResults).toMatchObject([{ type: "rejected", value: { message: "Fixture refusal" } }]);
  },
};

export const PersonalWorkspace: Story = {
  args: { kind: "personal" },
  async play({ canvasElement, args }) {
    await expect(within(canvasElement).getByRole("button", { name: args.removeLabel })).toBeDisabled();
  },
};

export const SystemOwner: Story = {
  args: { member: { roleId: SYSTEM_ROLES_ENUM.OWNER, isSystemRole: true } },
  globals: { theme: "dark" },
  async play({ canvasElement, args }) {
    await expect(within(canvasElement).getByRole("button", { name: args.removeLabel })).toBeDisabled();
  },
};
