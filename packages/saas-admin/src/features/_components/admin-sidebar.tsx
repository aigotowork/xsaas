/** @aiPurpose Compose the shared console with task-based, configuration-driven administration navigation. */
"use client";
import { clientAdminShellMessages } from "@xsaas/app/generated/i18n/messages.ts";

import type { ReactNode } from "react";
import { Menu, type MenuProps } from "antd";
import { BillingIcon as CreditCard, DocumentIcon as FileText, MessageIcon as MessageSquare, ConfigurationIcon as Settings2, TeamIcon as Users } from "@xsaas/ui/assets/families/icons/subjects.ts";
import type { AdminScreenContribution } from "@xsaas/saas-admin/composition/contracts.ts";
import { useAdminShellConfiguration } from "@xsaas/saas-admin/composition/shell.tsx";
import { AdminAccountMenu } from "@xsaas/saas-admin/features/_components/console/account-menu.tsx";
import { AdminConsoleLayout } from "@xsaas/saas-admin/features/_layouts/admin-console.layout.tsx";
import { selectAdminNavigation } from "@xsaas/saas-admin/features/_components/console/navigation/selection.ts";

import { useMessages } from "@xsaas/i18n/client.ts";
import { Link, usePathname } from "@xsaas/saas-client/runtime/navigation.tsx";

const EMPTY_ADMIN_SCREENS: readonly AdminScreenContribution[] = [];

/** @aiPurpose Compose console chrome while retaining server-rendered business children. @aiUsage Render once in the authenticated admin route layout. */
export function AdminShell({ children, screens = EMPTY_ADMIN_SCREENS }: { children: ReactNode; screens?: readonly AdminScreenContribution[] }) {
  return (
    <AdminConsoleLayout tools={<AdminAccountMenu />} sidebar={({ collapsed, onNavigate }) => <AdminSidebar screens={screens} collapsed={collapsed} onNavigate={onNavigate} />}>
      {children}
    </AdminConsoleLayout>
  );
}

/** @aiPurpose Show stable administration collections and select their deep-linked objects. @aiUsage The shared console supplies the responsive collapsed state. */
function AdminSidebar({ screens, collapsed = false, onNavigate }: { screens: readonly AdminScreenContribution[]; collapsed?: boolean; onNavigate?: () => void }) {
  const t = useMessages(clientAdminShellMessages);
  const { navigationLabels: labels, navigationAliases: aliases } = useAdminShellConfiguration();
  const pathname = usePathname();
  const groups = [
    { key: "customers", label: t.customersAndAccess(), icon: <Users size={18} /> },
    { key: "commerce", label: t.commercialOperations(), icon: <CreditCard size={18} /> },
    { key: "content", label: t.contentAndDiscovery(), icon: <FileText size={18} /> },
    { key: "support", label: t.communicationsAndSupport(), icon: <MessageSquare size={18} /> },
    { key: "platform", label: t.platformAndDevelopment(), icon: <Settings2 size={18} /> },
  ];
  const navigation: NavigationGroup[] = groups.map((group) => ({
    ...group,
    items: screens.flatMap((screen) => screen.navigation?.group === group.key
      ? [{ path: screen.path, label: renderNavigationLabel({ label: screen.navigation.label, labels }) }] : []),
  })).filter((group) => group.items.length > 0);
  const paths = navigation.flatMap((group) => group.items.map((item) => item.path));
  const selectedPath = selectAdminNavigation({ pathname, paths, aliases });
  const activeGroup = navigation.find((group) => group.items.some((item) => item.path === selectedPath));
  const items: MenuProps["items"] = navigation.map((group) => ({
    key: group.key,
    label: group.label,
    icon: group.icon,
    children: group.items.map((item) => ({
      key: item.path,
      icon: item.icon,
      label: <Link href={item.path} prefetch={item.path === selectedPath ? false : undefined} aria-current={item.path === selectedPath ? "page" : undefined}>{item.label}</Link>,
    })),
  }));

  return (
    <nav aria-label={t.navigation()}>
      <Menu
        key={`${pathname}:${collapsed}`}
        mode="inline"
        inlineCollapsed={collapsed}
        selectedKeys={selectedPath ? [selectedPath] : []}
        defaultOpenKeys={activeGroup ? [activeGroup.key] : ["customers"]}
        items={items}
        onClick={onNavigate}
        style={{ borderInlineEnd: 0 }}
      />
    </nav>
  );
}

interface NavigationItem {
  path: string;
  label: ReactNode;
  icon?: ReactNode;
}

function renderNavigationLabel({ label, labels }: {
  label: NonNullable<AdminScreenContribution["navigation"]>["label"];
  labels: ReturnType<typeof useAdminShellConfiguration>["navigationLabels"];
}) {
  if (typeof label !== "function") {
    return label;
  }
  if (!labels) {
    throw new Error("The selected Admin contribution requires application navigation labels.");
  }
  return label(labels);
}

interface NavigationGroup {
  key: string;
  label: string;
  icon: ReactNode;
  items: NavigationItem[];
}
