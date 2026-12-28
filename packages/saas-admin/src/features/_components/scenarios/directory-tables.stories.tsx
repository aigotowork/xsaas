/** @aiPurpose Exercise actual staff directories, URL filters and pattern previews with controlled native Action results. */
import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, fn, userEvent, waitFor, within } from "storybook/test";
import { DEFAULT_ADMIN_TABLE_PAGE_SIZE } from "@xsaas/app/config/constants.ts";
import { DEFAULT_LOCALE } from "@xsaas/app/config/i18n/config.ts";
import { getMessages } from "@xsaas/i18n/translator.ts";
import { clientAdminBlockedEmailsMessages, clientAdminOAuthAppsMessages, clientAdminTeamsMessages, clientAdminUsersMessages } from "@xsaas/app/generated/i18n/messages.ts";
import { UsersTable } from "../users/users-table";
import { TeamsTable } from "../teams/teams-table";
import { BlockedEmailsTable } from "../blocked-emails/blocked-emails-table";
import { AddBlockedEmailDialog } from "../blocked-emails/add-blocked-email-dialog";
import { OAuthAppsTable } from "../oauth-apps/oauth-apps-table";
import { AdminTableBody } from "../console/admin-table-body";
import { adminScene } from "./admin-scene.preview.tsx";
import { sceneBlocklist, sceneDate, sceneTeams, sceneUsers } from "./admin-data.fixture.ts";
import { countMatchingUsersAction, createBlockedEmailAction, getBlockedEmailsAction, getOAuthAppsAction, getTeamsAction, getUsersAction } from "./admin-actions.preview.ts";

const [usersT, blockT, oauthT, teamsT] = await Promise.all([
  getMessages({ locale: DEFAULT_LOCALE, module: clientAdminUsersMessages }),
  getMessages({ locale: DEFAULT_LOCALE, module: clientAdminBlockedEmailsMessages }),
  getMessages({ locale: DEFAULT_LOCALE, module: clientAdminOAuthAppsMessages }),
  getMessages({ locale: DEFAULT_LOCALE, module: clientAdminTeamsMessages }),
]);
const meta = {
  title: "Admin/Directories/Staff collections",
  component: UsersTable,
  subcomponents: { TeamsTable, BlockedEmailsTable, AddBlockedEmailDialog, OAuthAppsTable, AdminTableBody },
  decorators: [adminScene],
  globals: { locale: DEFAULT_LOCALE },
  parameters: { docs: { description: { component: "Production tables and effects use typed Action fixtures. The canonical admin scene owns in-memory query updates. No list, registration or OAuth provider is called." } } },
} satisfies Meta<typeof UsersTable>;
export default meta;
type Story = StoryObj<typeof meta>;

export const FilterUsers: Story = {
  beforeEach() { getUsersAction.mockResolvedValue({ data: sceneUsers }); },
  async play({ canvasElement }) {
    const canvas = within(canvasElement);
    const unfilteredQuery = { bannedOnly: false, page: 1, pageSize: DEFAULT_ADMIN_TABLE_PAGE_SIZE, emailFilter: "" };
    await expect(await canvas.findByRole("link", { name: sceneUsers.users[0].email })).toBeVisible();
    const bannedOnly = canvas.getByRole("checkbox", { name: usersT.bannedOnly() });
    await expect(bannedOnly).not.toBeChecked();
    await expect(getUsersAction).toHaveBeenLastCalledWith(unfilteredQuery);
    await userEvent.click(bannedOnly);
    await waitFor(async () => {
      await expect(bannedOnly).toBeChecked();
      await expect(getUsersAction).toHaveBeenLastCalledWith({ ...unfilteredQuery, bannedOnly: true });
    });
    await userEvent.click(bannedOnly);
    await waitFor(async () => {
      await expect(bannedOnly).not.toBeChecked();
      await expect(getUsersAction).toHaveBeenLastCalledWith(unfilteredQuery);
    });
  },
};
export const NoUsers: Story = { beforeEach() { getUsersAction.mockResolvedValue({ data: { ...sceneUsers, users: [], totalCount: 0 } }); } };
export const UsersUnavailable: Story = {
  beforeEach() { getUsersAction.mockResolvedValue({ serverError: { code: "FORBIDDEN", message: usersT.fetchError() } }); },
  async play({ canvasElement }) { await expect(await within(canvasElement).findByRole("alert")).toHaveTextContent(usersT.fetchError()); },
};
export const Workspaces: Story = {
  beforeEach() { getTeamsAction.mockResolvedValue({ data: sceneTeams }); },
  render: () => <TeamsTable />,
  async play({ canvasElement }) {
    const canvas = within(canvasElement);
    const selection = await canvas.findByRole("checkbox", { name: teamsT.selectTeam({ name: sceneTeams.teams[0].name }) });
    await expectInertMeasurementRow(canvasElement);
    await expect(selection).toBeEnabled();
    selection.focus();
    await expect(selection).toHaveFocus();
  },
};
export const NoWorkspaces: Story = {
  beforeEach() { getTeamsAction.mockResolvedValue({ data: { ...sceneTeams, teams: [], totalCount: 0 } }); },
  render: () => <TeamsTable />,
  async play({ canvasElement }) {
    await expect(await within(canvasElement).findByText(teamsT.empty())).toBeVisible();
    await expectInertMeasurementRow(canvasElement);
    const scrollRegion = within(canvasElement).getByRole("table").parentElement;
    await expect(scrollRegion).toHaveClass("ant-table-content");
    await expect(scrollRegion).toHaveAttribute("tabindex", "0");
    scrollRegion?.focus();
    await expect(scrollRegion).toHaveFocus();
  },
};
export const RegistrationRestrictions: Story = { beforeEach() { getBlockedEmailsAction.mockResolvedValue({ data: sceneBlocklist }); }, render: () => <BlockedEmailsTable /> };
export const NoRestrictions: Story = { beforeEach() { getBlockedEmailsAction.mockResolvedValue({ data: { ...sceneBlocklist, entries: [], totalCount: 0 } }); }, render: () => <BlockedEmailsTable /> };
export const PatternPreviewAndCreate: Story = {
  beforeEach() {
    countMatchingUsersAction.mockResolvedValue({ data: { count: 2 } });
    createBlockedEmailAction.mockResolvedValue({ data: sceneBlocklist.entries[0] });
    added.mockClear();
  },
  render: () => <AddBlockedEmailDialog onAdded={added} />,
  async play({ canvasElement }) {
    await userEvent.click(within(canvasElement).getByRole("button", { name: blockT.blockAddress() }));
    const dialog = await within(document.body).findByRole("dialog");
    await userEvent.type(within(dialog).getByRole("textbox", { name: blockT.pattern() }), sceneBlocklist.entries[0].pattern);
    await userEvent.tab();
    const review = await within(dialog).findByRole("link");
    await expect(review).toHaveAttribute("href", expect.stringContaining("email="));
    await expect(countMatchingUsersAction).toHaveBeenCalledWith({ pattern: sceneBlocklist.entries[0].pattern });
    await userEvent.click(within(dialog).getByRole("button", { name: blockT.add() }));
    await waitFor(() => expect(added).toHaveBeenCalledOnce());
    await waitFor(() => expect(within(document.body).queryByRole("dialog")).not.toBeInTheDocument());
  },
};
export const OAuthSources: Story = {
  beforeEach() {
    getOAuthAppsAction.mockResolvedValue({ data: { apps: [{ id: "oauth-scene", clientId: "scene-client", name: "Support client", logoUri: null, redirectUris: ["https://client.example.test/callback"], redirectHosts: ["client.example.test"], registrationSource: "dcr", verifiedAt: null, lastRenewedAt: null, createdAt: sceneDate, updatedAt: sceneDate }], totalCount: 1, totalPages: 1 } });
  },
  render: () => <OAuthAppsTable />,
  async play({ canvasElement }) {
    const canvas = within(canvasElement);
    const actions = await canvas.findByRole("button", { name: oauthT.openMenu() });
    await expectInertMeasurementRow(canvasElement);
    await expectOAuthHeaderAvailable(canvasElement);
    await expect(actions).toBeEnabled();
    actions.focus();
    await expect(actions).toHaveFocus();
    await userEvent.click(actions);
    await userEvent.click(await within(document.body).findByRole("menuitem", { name: oauthT.deleteAction() }));
    const dialog = await within(document.body).findByRole("dialog");
    await expect(dialog).toHaveTextContent(oauthT.deleteConsequence());
    await userEvent.click(within(dialog).getByRole("button", { name: oauthT.cancel() }));
    await waitFor(() => expect(within(document.body).queryByRole("dialog")).not.toBeInTheDocument());
  },
};
export const NoOAuthApps: Story = {
  beforeEach() { getOAuthAppsAction.mockResolvedValue({ data: { apps: [], totalCount: 0, totalPages: 0 } }); },
  render: () => <OAuthAppsTable />,
  globals: { theme: "dark" },
  async play({ canvasElement }) {
    await expect(await within(canvasElement).findByText(oauthT.empty())).toBeVisible();
    await expectInertMeasurementRow(canvasElement);
    await expectOAuthHeaderAvailable(canvasElement);
  },
};

async function expectInertMeasurementRow(canvasElement: HTMLElement) {
  const measureRow = canvasElement.querySelector("tr.ant-table-measure-row");
  await expect(measureRow).toHaveAttribute("aria-hidden", "true");
  await expect(measureRow).toHaveProperty("inert", true);
}

async function expectOAuthHeaderAvailable(canvasElement: HTMLElement) {
  const help = within(canvasElement).getByRole("button", { name: oauthT.columnVerified() });
  await expect(help).toBeEnabled();
  await expect(help.closest("[inert], [aria-hidden='true']")).toBeNull();
}

const added = fn();
