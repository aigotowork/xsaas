/** @aiPurpose Show truncated rosters, personal workspace constraints, invitations, rename and read-only bulk copying. */
import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, fn, userEvent, waitFor, within } from "storybook/test";
import { DEFAULT_LOCALE } from "@xsaas/app/config/i18n/config.ts";
import { getMessages } from "@xsaas/i18n/translator.ts";
import { clientAdminTeamsMessages } from "@xsaas/app/generated/i18n/messages.ts";
import { SYSTEM_ROLES_ENUM } from "@xsaas/saas-server/modules/teams/policy/team-roles.ts";
import { TeamMembersTable } from "./team-members-table";
import { TeamInvitations } from "./team-invitations";
import { TeamSections } from "./team-sections";
import { RenameTeam } from "./rename-team";
import { TeamsBulkActions, toTeamsCsv } from "./teams-bulk-actions";
import { UserTeams } from "../users/user-teams";
import { adminScene, clipboardWrite, controlledClipboard } from "../scenarios/admin-scene.preview.tsx";
import { sceneInvitation, sceneKey, sceneMember, sceneMembership, sceneTeam, sceneTeams, sceneUser, sceneUserId } from "../scenarios/admin-data.fixture.ts";
import { browserActionClient } from "../scenarios/admin-runtime.preview.ts";
import { setTeamNameAction } from "../scenarios/admin-actions.preview.ts";

const t = await getMessages({ locale: DEFAULT_LOCALE, module: clientAdminTeamsMessages });
const meta = {
  title: "Admin/Workspaces/Details",
  component: TeamMembersTable,
  subcomponents: { TeamSections, TeamInvitations, RenameTeam, TeamsBulkActions, UserTeams },
  decorators: [adminScene], globals: { locale: DEFAULT_LOCALE },
  args: { teamId: sceneTeam.id, teamName: sceneTeam.name, members: { items: [sceneMember, { ...sceneMember, membershipId: "owner", userId: "scene-owner", email: "owner@example.test", roleId: SYSTEM_ROLES_ENUM.OWNER }], hasMore: true }, memberCount: 75, kind: "shared" },
} satisfies Meta<typeof TeamMembersTable>;
export default meta;
type Story = StoryObj<typeof meta>;

export const BoundedRoster: Story = {};
export const NoMembers: Story = { args: { members: { items: [], hasMore: false }, memberCount: 0 } };
export const PersonalOwner: Story = {
  args: { kind: "personal", members: { items: [{ ...sceneMember, roleId: SYSTEM_ROLES_ENUM.OWNER }], hasMore: false }, memberCount: 1 },
  async play({ canvasElement }) { await expect(within(canvasElement).getByRole("button", { name: t.removeMember() })).toBeDisabled(); },
};
export const Invitations: Story = { render: () => <TeamInvitations kind="shared" invitations={{ items: [sceneInvitation], hasMore: true }} /> };
export const PersonalInvitations: Story = { render: () => <TeamInvitations kind="personal" invitations={{ items: [], hasMore: false }} /> };
export const UserRelationships: Story = { render: () => <UserTeams userId={sceneUserId} teams={[sceneMembership, { ...sceneMembership, membershipId: "personal", kind: "personal", teamId: "personal-team", teamName: "Personal workspace", roleId: SYSTEM_ROLES_ENUM.OWNER, personalOwnerId: sceneUserId }]} /> };
export const NoRelationships: Story = { render: () => <UserTeams userId={sceneUserId} teams={[]} /> };
export const RenameWorkspace: Story = {
  beforeEach() { setTeamNameAction.mockResolvedValue({ data: { id: sceneTeam.id, name: "Support team", slug: sceneTeam.slug } }); },
  render: () => <RenameTeam teamId={sceneTeam.id} currentName={sceneTeam.name} />,
  async play({ canvasElement }) {
    await userEvent.click(within(canvasElement).getByRole("button", { name: t.rename() }));
    const dialog = await within(document.body).findByRole("dialog");
    const name = within(dialog).getByRole("textbox", { name: t.teamName() });
    await userEvent.clear(name);
    await userEvent.type(name, "Support team");
    await userEvent.click(within(dialog).getByRole("button", { name: t.saveName() }));
    await waitFor(() => expect(setTeamNameAction).toHaveBeenCalledWith({ teamId: sceneTeam.id, name: "Support team" }));
    await waitFor(() => expect(within(document.body).queryByRole("dialog")).not.toBeInTheDocument());
  },
};
export const CopySelection: Story = {
  beforeEach: controlledClipboard,
  render: () => <TeamsBulkActions teams={sceneTeams.teams} onClear={fn()} />,
  async play({ canvasElement }) {
    await userEvent.click(within(canvasElement).getByRole("button", { name: t.copyCsv() }));
    await waitFor(() => expect(clipboardWrite).toHaveBeenCalledWith(toTeamsCsv(sceneTeams.teams)));
  },
};

export const GuardedTeamSnapshot: Story = {
  beforeEach() {
    browserActionClient.getAdminTeamSections.mockResolvedValue({
      members: { items: [sceneMember], hasMore: false },
      invitations: { items: [sceneInvitation], hasMore: false },
      apiKeys: { items: [{ ...sceneKey, ownerId: sceneUserId, ownerEmail: sceneUser.email }], hasMore: false },
    });
  },
  render: () => <TeamSections teamId={sceneTeam.id} teamName={sceneTeam.name} memberCount={sceneTeam.memberCount} kind={sceneTeam.kind} />,
  async play({ canvasElement }) {
    const canvas = within(canvasElement);
    const memberLinks = await canvas.findAllByRole("link", { name: sceneUser.email });
    await expect(memberLinks[0]).toBeVisible();
    await expect(canvas.getByText(sceneInvitation.email)).toBeVisible();
    await expect(canvas.getByText(sceneKey.name)).toBeVisible();
    await expect(browserActionClient.getAdminTeamSections).toHaveBeenCalledTimes(1);
    await expect(browserActionClient.getAdminTeamSections).toHaveBeenCalledWith({ teamId: sceneTeam.id }, { signal: expect.any(AbortSignal) });
  },
};
