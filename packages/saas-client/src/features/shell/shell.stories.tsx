/** @aiPurpose Exercise the real signed-in sidebar, navigation disclosure, workspace rollback and user menus. */
import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, getSuggestedQuery, mocked, userEvent, waitFor, within } from "storybook/test";
import { ThemeProvider } from "next-themes";
import { Toaster, toast } from "sonner";
import { updateSelectedTeamAction } from "@xsaas/app/generated/browser/workspaces.ts";
import { DEFAULT_LOCALE, isKnownLocale } from "@xsaas/app/config/i18n/config.ts";
import { clientDashboardWorkspaceMessages, clientSidebarMessages, clientSidebaruserMessages } from "@xsaas/app/generated/i18n/messages.ts";
import { getMessages } from "@xsaas/i18n/translator.ts";
import { SidebarProvider, SidebarTrigger, SidebarInset } from "@xsaas/ui/components/navigation/sidebar.tsx";
import { useSessionStore } from "@xsaas/saas-client/runtime/state/session.ts";
import { isSharedWorkspaceCreationEnabled } from "@xsaas/saas-server/modules/workspaces/policy/index.ts";
import { AppSidebar } from "@xsaas/saas-client/features/shell/app-sidebar.tsx";
import { NavMain } from "@xsaas/saas-client/features/shell/nav-main.tsx";
import { NavUser } from "@xsaas/saas-client/features/shell/nav-user.tsx";
import { TeamSwitcher } from "@xsaas/saas-client/features/shell/team-switcher.tsx";
import { getAppSidebarData } from "@xsaas/saas-client/features/shell/app-sidebar-data.ts";
import { installShellSession, shellSession } from "@xsaas/saas-client/features/shell/shell.fixture.ts";

const sidebarData = getAppSidebarData({ session: shellSession });
const meta = {
  title: "Workspace/Shell/Signed-in navigation",
  component: AppSidebar,
  subcomponents: { NavMain, NavUser, TeamSwitcher },
  args: { serverSession: shellSession },
  decorators: [(Story, { globals }) => <ThemeProvider attribute="class" forcedTheme={globals.theme === "dark" ? "dark" : "light"}><SidebarProvider><Story /></SidebarProvider><Toaster /></ThemeProvider>],
  render: (args) => <><AppSidebar {...args} /><SidebarInset><SidebarTrigger /></SidebarInset></>,
  loaders: [async ({ globals }) => {
    const locale = isKnownLocale(globals.locale) ? globals.locale : DEFAULT_LOCALE;
    const [sidebar, workspace, user] = await Promise.all([getMessages({ locale, module: clientSidebarMessages }), getMessages({ locale, module: clientDashboardWorkspaceMessages }), getMessages({ locale, module: clientSidebaruserMessages })]);
    return { sidebar, workspace, user };
  }],
  beforeEach() {
    const restoreSession = installShellSession();
    mocked(updateSelectedTeamAction).mockReset().mockImplementation(async ({ selectedTeam }) => ({ data: { success: true, selectedTeam } }));
    return () => { restoreSession(); toast.dismiss(); };
  },
  parameters: { docs: { description: { component: "Production shell composition with deterministic user and personal/shared workspace facts. Session state is restored after each story; workspace Actions and the framework router are simulated. Settings expand locally; billing visibility respects the supplied flag. Language persistence, sign-out and live workspace authorization remain application journeys." } } },
} satisfies Meta<typeof AppSidebar>;

export default meta;
type Story = StoryObj<typeof meta>;

export const SettingsDisclosure: Story = {
  async play({ canvasElement, loaded }) {
    const body = within(canvasElement.ownerDocument.body);
    if (window.matchMedia("(max-width: 47.999rem)").matches) {
      await userEvent.click(within(canvasElement).getByRole("button"));
      await body.findByRole("dialog");
    }
    const settings = body.getByRole("button", { name: loaded.sidebar.nav.settings() });
    await userEvent.click(settings);
    await expect(settings).toHaveAttribute("aria-expanded", "true");
    await expect(body.getByRole("link", { name: loaded.sidebar.nav.security() })).toHaveAttribute("href", expect.stringMatching(/\/settings\/security$/));
  },
};

export const MainNavigation: Story = {
  render: () => <NavMain items={sidebarData.navMain} />,
  async play({ canvasElement, loaded }) {
    const canvas = within(canvasElement);
    const settings = canvas.getByRole("button", { name: loaded.sidebar.nav.settings() });
    settings.focus();
    await userEvent.keyboard("{Enter}");
    await expect(settings).toHaveAttribute("aria-expanded", "true");
    await expect(canvas.getByRole("link", { name: loaded.sidebar.nav.apiMcp() })).toBeVisible();
    await userEvent.keyboard("{Enter}");
    await expect(settings).toHaveAttribute("aria-expanded", "false");
  },
};

export const WorkspaceRefusalRestoresSelection: Story = {
  render: () => <TeamSwitcher teams={sidebarData.teams} selectedTeamId={shellSession.selectedTeam} />,
  async play({ canvasElement, loaded }) {
    const body = within(canvasElement.ownerDocument.body);
    const trigger = within(canvasElement).getByRole("button");
    await userEvent.click(trigger);
    const menu = await body.findByRole("menu");
    await waitFor(() => expect(within(menu).getByRole("menuitem", { name: /Field research workspace/ })).toBeVisible());
    if (!isSharedWorkspaceCreationEnabled()) {
      await expect(updateSelectedTeamAction).not.toHaveBeenCalled();
      logShellPopupSnapshot({ canvasElement, trigger, popup: menu, scenario: "Workspace Refusal Restores Selection", phase: "before-a11y-shared-disabled" });
      return;
    }
    const request = Promise.withResolvers<Awaited<ReturnType<typeof updateSelectedTeamAction>>>();
    mocked(updateSelectedTeamAction).mockReturnValueOnce(request.promise);
    try {
      await userEvent.click(within(menu).getByRole("menuitem", { name: /Field research workspace/ }));
      await waitFor(() => expect(useSessionStore.getState().session?.selectedTeam).toBe("shared-fixture"));
    } finally {
      request.resolve({ serverError: { code: "SERVICE_UNAVAILABLE", message: loaded.workspace.switchWorkspace() } });
    }
    await waitFor(() => expect(useSessionStore.getState().session?.selectedTeam).toBe(shellSession.selectedTeam));
    await expect(updateSelectedTeamAction).toHaveBeenCalledWith({ selectedTeam: "shared-fixture" });
    await expect(within(canvasElement).getByRole("button")).toHaveTextContent(loaded.workspace.personalName());
    await waitFor(async () => {
      await expect(trigger).toHaveAttribute("aria-expanded", "false");
      await expect(menu).not.toBeInTheDocument();
      await expect(body.queryByRole("menu")).not.toBeInTheDocument();
      await expect(trigger).toHaveFocus();
    });
    logShellPopupSnapshot({ canvasElement, trigger, popup: menu, scenario: "Workspace Refusal Restores Selection", phase: "before-a11y-after-refusal-close" });
  },
};

export const AccountWithoutBilling: Story = {
  render: () => <NavUser session={shellSession} billingEnabled={false} />,
  async play({ canvasElement, loaded }) {
    const body = within(canvasElement.ownerDocument.body);
    const trigger = within(canvasElement).getByRole("button");
    trigger.focus();
    await userEvent.keyboard("{Enter}");
    const menu = await body.findByRole("menu");
    await waitFor(() => expect(within(menu).getByRole("menuitem", { name: loaded.user.account() })).toBeVisible());
    await expect(within(menu).queryByRole("menuitem", { name: loaded.user.billing() })).not.toBeInTheDocument();
    await userEvent.keyboard("{Escape}");
    try {
      await waitFor(() => expect(trigger).toHaveFocus());
    } catch (error) {
      logShellPopupSnapshot({ canvasElement, trigger, popup: menu, scenario: "Account Without Billing", phase: "escape-focus-failure" });
      throw error;
    }
    await userEvent.keyboard("{Enter}");
    await waitFor(() => expect(body.getByRole("menu")).toBeVisible());
  },
};

export const LoadingIdentity: Story = {
  beforeEach() {
    useSessionStore.setState({ session: null, isLoading: true });
  },
  render: () => <NavUser session={null} />,
};

export const SignedOutIdentity: Story = {
  beforeEach() {
    useSessionStore.getState().clearSession();
  },
  render: () => <NavUser session={null} />,
  async play({ canvasElement }) {
    await expect(within(canvasElement).queryByRole("button")).not.toBeInTheDocument();
  },
};

export const DarkSettings: Story = { ...SettingsDisclosure, globals: { theme: "dark" } };

function logShellPopupSnapshot({ canvasElement, trigger, popup, scenario, phase }: {
  canvasElement: HTMLElement;
  trigger: HTMLElement;
  popup: HTMLElement;
  scenario: string;
  phase: string;
}) {
  const document = canvasElement.ownerDocument;

  function describeElement(element: Element | null) {
    if (!element) {
      return null;
    }
    const style = getComputedStyle(element);
    const rect = element.getBoundingClientRect();
    // Unmounted portals have no document root for accessible-name ID references.
    const suggestedRole = element.isConnected && element instanceof HTMLElement ? getSuggestedQuery(element, "get", "Role") : undefined;
    return {
      tag: element.tagName,
      id: element.id,
      role: suggestedRole?.queryArgs[0] ?? element.getAttribute("role"),
      accessibleNamePattern: suggestedRole?.queryArgs[1]?.name?.toString(),
      text: element.textContent?.trim(),
      connected: element.isConnected,
      attributes: Object.fromEntries(Array.from(element.attributes, (attribute) => [attribute.name, attribute.value])),
      hiddenAncestor: element.closest("[hidden], [inert], [aria-hidden='true']")?.tagName ?? null,
      visibility: {
        native: element.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true }),
        display: style.display,
        visibility: style.visibility,
        opacity: style.opacity,
        rect: { x: rect.x, y: rect.y, width: rect.width, height: rect.height },
      },
      computedAnimation: {
        name: style.animationName,
        duration: style.animationDuration,
        delay: style.animationDelay,
        fillMode: style.animationFillMode,
        playState: style.animationPlayState,
        iterationCount: style.animationIterationCount,
        transitionProperty: style.transitionProperty,
        transitionDuration: style.transitionDuration,
      },
      animations: element.getAnimations().map((animation) => ({
        type: animation.constructor.name,
        playState: animation.playState,
        pending: animation.pending,
        currentTime: animation.currentTime === null ? null : String(animation.currentTime),
        startTime: animation.startTime === null ? null : String(animation.startTime),
        playbackRate: animation.playbackRate,
        timing: animation.effect?.getComputedTiming(),
      })),
    };
  }

  console.info("[workspace-shell-popup]", JSON.stringify({
    scenario,
    phase,
    viewport: { width: window.innerWidth, height: window.innerHeight },
    trigger: describeElement(trigger),
    popup: describeElement(popup),
    activeElement: describeElement(document.activeElement),
    guards: Array.from(document.querySelectorAll("[data-base-ui-focus-guard]"), describeElement),
  }));
}
