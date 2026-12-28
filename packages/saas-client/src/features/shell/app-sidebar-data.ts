import type { ComponentType } from "react";
type Route = string;
import { OrganizationIcon as Building2, BillingIcon as CreditCard, PromotionIcon as Gift, ConfigurationIcon as Settings2, SecurityIcon as Shield, TerminalIcon as SquareTerminal, TeamIcon as Users, ProfileIcon as UserRound } from "@xsaas/ui/assets/families/icons/subjects.ts";

import { ROLES_ENUM } from "@xsaas/saas-server/modules/identity/policy/roles.ts";
import { SETTINGS_API_MCP_PATH } from "@xsaas/app/config/constants.ts";
import type { SessionValidationResult } from "@xsaas/saas-server/contracts/types.ts";
import type { MessageCatalog } from "@xsaas/app/generated/i18n/catalog";
import { WORKSPACE_MODE, type WorkspaceKind, type WorkspaceMode } from "@xsaas/app/config/constants/workspaces.ts";
import { isSharedWorkspaceCreationEnabled } from "@xsaas/saas-server/modules/workspaces/policy/index.ts";

// Valid keys under the `Client.Sidebar.nav.*` message namespace, derived from the
// source catalog so the type stays in sync without duplicating the key list.
type SidebarNavKey = keyof MessageCatalog["Client"]["Sidebar"]["nav"];

export type NavItem = {
  title: string;
  // Stable i18n key (under the `Sidebar.nav.*` namespace) used to translate the
  // title at render time. `title` is kept as a stable English fallback so the
  // data builder stays a pure, translation-free module (see app-sidebar-data.test.ts).
  titleKey?: SidebarNavKey;
  url: Route;
  icon?: ComponentType;
}

export type NavMainItem = NavItem & {
  isActive?: boolean;
  items?: NavItem[];
}

type AppSidebarData = {
  user: {
    name: string;
    email: string;
  };
  teams: {
    id: string;
    name: string;
    slug: string;
    kind?: WorkspaceKind;
    logo: ComponentType;
    role: string;
  }[];
  navMain: NavMainItem[];
}

export function getAppSidebarData({
  session,
  billingEnabled = true,
  workspaceMode = WORKSPACE_MODE,
}: {
  session: SessionValidationResult | null;
  // Server-evaluated isBillingEnabled(); when false the Billing nav item is hidden
  // (the flag hides billing UI entirely, not just the destination page).
  billingEnabled?: boolean;
  workspaceMode?: WorkspaceMode;
}): AppSidebarData {
  return {
    user: {
      name: session?.user?.firstName || "User",
      email: session?.user?.email || "user@example.com",
    },
    teams: session?.teams?.map((team) => ({
      id: team.id,
      name: team.name,
      slug: team.slug,
      kind: team.kind,
      // TODO Get the actual logo when we implement team avatars
      logo: team.kind === "personal" ? UserRound : Building2,
      role: team.role.name || "Member",
    })) ?? [],
    navMain: [
      {
        title: "Dashboard",
        titleKey: "dashboard",
        url: "/dashboard",
        icon: SquareTerminal,
        isActive: true,
      },
      ...(isSharedWorkspaceCreationEnabled(workspaceMode) || session?.teams?.some((team) => team.kind !== "personal") ? [{
        title: "Teams",
        titleKey: "teams",
        url: "/dashboard/teams",
        icon: Users,
      } as NavMainItem] : []),
      ...(billingEnabled ? [
        {
          title: "Billing",
          titleKey: "billing",
          url: "/dashboard/billing",
          icon: CreditCard,
        } as NavMainItem,
      ] : []),
      {
        title: "Promotions",
        titleKey: "promotions",
        url: "/dashboard/promotions",
        icon: Gift,
      },
      {
        title: "Settings",
        titleKey: "settings",
        url: "/settings",
        icon: Settings2,
        items: [
          {
            title: "Profile",
            titleKey: "profile",
            url: "/settings",
          },
          {
            title: "Security",
            titleKey: "security",
            url: "/settings/security",
          },
          {
            title: "Sessions",
            titleKey: "sessions",
            url: "/settings/sessions",
          },
          {
            title: "API & MCP",
            titleKey: "apiMcp",
            url: SETTINGS_API_MCP_PATH,
          },
          {
            title: "Change Password",
            titleKey: "changePassword",
            url: "/forgot-password",
          },
        ],
      },
      ...(session?.user?.role === ROLES_ENUM.ADMIN ? [
        {
          title: "Admin Panel",
          titleKey: "adminPanel",
          url: "/admin",
          icon: Shield,
        } as NavMainItem,
      ] : []),
    ],
  };
}
