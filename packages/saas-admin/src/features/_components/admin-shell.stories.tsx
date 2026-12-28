/** @aiPurpose Exercise responsive real console chrome, account menu and native display blocks with safe projections. */
import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, mocked, userEvent, waitFor, within } from "storybook/test";
import { DEFAULT_LOCALE } from "@xsaas/app/config/i18n/config.ts";
import { getMessages } from "@xsaas/i18n/translator.ts";
import { clientAdminShellMessages, clientSidebaruserMessages } from "@xsaas/app/generated/i18n/messages.ts";
import { signOutAction } from "@xsaas/app/generated/browser/identity.ts";
import { useSessionStore } from "@xsaas/saas-client/runtime/state/session.ts";
import { identityAdminFeature } from "../../composition/features";
import { AdminShell } from "./admin-sidebar";
import { AdminAccountMenu } from "./console/account-menu";
import { AdminConsoleProvider } from "./console/console-provider";
import { TeamOverviewCards } from "./teams/team-overview-cards";
import { ZonePurgeMissingAlert } from "./zone-purge-missing-alert";
import { adminScene } from "./scenarios/admin-scene.preview.tsx";
import { StarterAdminShell } from "@xsaas/app/admin/src/shell.tsx";
import { sceneTeam } from "./scenarios/admin-data.fixture.ts";

const [shellT, accountT] = await Promise.all([
  getMessages({ locale: DEFAULT_LOCALE, module: clientAdminShellMessages }),
  getMessages({ locale: DEFAULT_LOCALE, module: clientSidebaruserMessages }),
]);
// rc-dropdown and rc-drawer read keyCode; native browser keys supply it.
const escapeKeyboard = "__vitest_browser__" in globalThis
  ? (await import("vitest/browser")).userEvent
  : userEvent;
const meta = {
  title: "Admin/Console/Shell", component: AdminShell,
  subcomponents: { AdminConsoleProvider, AdminAccountMenu, TeamOverviewCards, ZonePurgeMissingAlert },
  decorators: [(Story) => <StarterAdminShell><Story /></StarterAdminShell>, adminScene], globals: { locale: DEFAULT_LOCALE },
  args: { screens: identityAdminFeature.screens, children: <TeamOverviewCards team={sceneTeam} /> },
  beforeEach() {
    const previous = useSessionStore.getState();
    useSessionStore.setState({ session: null, isLoading: false });
    return () => useSessionStore.setState(previous);
  },
  parameters: { nextjs: { navigation: { pathname: "/admin/teams/scene-team" } }, docs: { description: { component: "The production shell, provider and display cards render with fixture projections. The account menu starts without a hydrated session; refused sign-out uses the host's single typed identity spy and cannot navigate." } } },
} satisfies Meta<typeof AdminShell>;
export default meta;
type Story = StoryObj<typeof meta>;

export const ResponsiveNavigation: Story = {
  async play({ canvasElement }) {
    const canvas = within(canvasElement);
    const mobile = window.innerWidth < 992;
    const trigger = await canvas.findByRole("button", { name: mobile ? shellT.openMenu() : shellT.collapseMenu() });
    trigger.focus();
    await userEvent.keyboard("{Enter}");
    if (mobile) {
      const dialog = await within(document.body).findByRole("dialog");
      const workspaces = within(dialog).getByRole("link", { name: shellT.workspaces() });
      await expect(workspaces).toBeVisible();
      workspaces.focus();
      await expect(workspaces).toHaveFocus();
      await escapeKeyboard.keyboard("{Escape}");
      await waitFor(() => expect(dialog).not.toBeVisible());
      await waitFor(() => expect(trigger).toHaveFocus());
    } else {
      await expect(canvas.getByRole("button", { name: shellT.expandMenu() })).toHaveAttribute("aria-expanded", "false");
    }
    await expect(canvas.getAllByRole("banner")).toHaveLength(1);
  },
};
export const DarkSpanishShell: Story = {
  globals: { theme: "dark", locale: "es" },
  async play({ canvasElement }) {
    await expect(within(canvasElement).getAllByRole("banner")).toHaveLength(1);
  },
};
export const AccountMenuKeyboard: Story = {
  render: () => <AdminAccountMenu />,
  async play({ canvasElement }) {
    const trigger = within(canvasElement).getByRole("button", { name: (name) => name.startsWith(accountT.account()) });
    trigger.focus();
    await userEvent.keyboard("{Enter}");
    const menu = await within(document.body).findByRole("menu");
    await waitFor(() => expect(menu).toBeVisible());
    await waitFor(() => expect(within(menu).getByRole("menuitem", { name: accountT.account() })).toHaveFocus());
    await escapeKeyboard.keyboard("{Escape}");
    await waitFor(() => expect(menu).not.toBeVisible());
    await expect(trigger).toHaveFocus();
  },
};
export const SignOutRefused: Story = {
  beforeEach() { mocked(signOutAction).mockResolvedValue({ serverError: { code: "FORBIDDEN", message: "Scenario sign-out refusal" } }); },
  render: () => <AdminAccountMenu />,
  async play({ canvasElement }) {
    await userEvent.click(within(canvasElement).getByRole("button", { name: (name) => name.startsWith(accountT.account()) }));
    const signOut = await within(document.body).findByRole("menuitem", { name: accountT.logOut() });
    await waitFor(() => expect(signOut).toBeVisible());
    await userEvent.click(signOut);
    await waitFor(() => expect(signOutAction).toHaveBeenCalledOnce());
    const refusal = await within(document.body).findByText("Scenario sign-out refusal");
    await waitFor(() => expect(refusal).toBeVisible());
  },
};
export const PersonalWorkspaceFacts: Story = { render: () => <TeamOverviewCards team={{ ...sceneTeam, kind: "personal", personalOwnerId: "scene-user", memberCount: 1, description: null }} /> };
export const MissingPurgeConfiguration: Story = { render: () => <ZonePurgeMissingAlert /> };
