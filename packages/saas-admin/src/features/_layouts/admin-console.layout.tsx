/** @aiPurpose Arrange the shared administration navigation, tools and server-provided page subtree. */
"use client";
import { clientAdminShellMessages } from "@xsaas/app/generated/i18n/messages.ts";

import { useState, type ReactNode } from "react";
import { ProLayout } from "@ant-design/pro-components";
import { Button, Drawer, Grid, Space, Typography } from "antd";
import { MenuIcon, CloseSidebarIcon as PanelLeftClose, OpenSidebarIcon as PanelLeftOpen } from "@xsaas/ui/assets/families/icons/navigation.ts";
import { SecurityIcon as Shield } from "@xsaas/ui/assets/families/icons/subjects.ts";
import { useMessages } from "@xsaas/i18n/client.ts";
import { Link, usePathname } from "@xsaas/saas-client/runtime/navigation.tsx";
import "@xsaas/saas-admin/features/_layouts/admin-console.styles.css";

/** @aiPurpose Own console regions and responsive navigation. @aiUsage Supply a sidebar renderer, global tools and route content under AdminConsoleProvider. */
export function AdminConsoleLayout({ sidebar, tools, children }: AdminConsoleLayoutProps) {
  const t = useMessages(clientAdminShellMessages);
  const screens = Grid.useBreakpoint();
  const desktop = Boolean(screens.lg);
  const pathname = usePathname();
  const [collapsed, setCollapsed] = useState(false);
  const [mobilePath, setMobilePath] = useState<string | null>(null);
  const mobileOpen = mobilePath === pathname;

  function toggleNavigation() {
    if (desktop) {
      setCollapsed((value) => !value);
    } else {
      setMobilePath(mobileOpen ? null : pathname);
    }
  }

  return (
    <>
      <ProLayout
        className="admin-console"
        title={t.panel()}
        location={{ pathname }}
        layout="mix"
        disableMobile
        breakpoint={false}
        collapsed={collapsed}
        onCollapse={setCollapsed}
        collapsedButtonRender={false}
        menuRender={desktop ? undefined : false}
        menuContentRender={() => sidebar({ collapsed })}
        siderWidth={256}
        fixSiderbar
        fixedHeader
        pageTitleRender={false}
        headerRender={() => (
          <div className="admin-console-header">
            <Space>
              <Button
                type="text"
                aria-label={desktop ? (collapsed ? t.expandMenu() : t.collapseMenu()) : t.openMenu()}
                aria-expanded={desktop ? !collapsed : mobileOpen}
                onClick={toggleNavigation}
                icon={desktop ? (collapsed ? <PanelLeftOpen size={18} /> : <PanelLeftClose size={18} />) : <MenuIcon size={18} />}
              />
              <Link href="/admin" aria-label={t.panel()}>
                <Space><Shield size={20} aria-hidden /><Typography.Text strong>{desktop ? t.panel() : t.admin()}</Typography.Text></Space>
              </Link>
            </Space>
            {tools}
          </div>
        )}
      >
        {children}
      </ProLayout>
      <Drawer
        title={t.navigation()}
        placement="left"
        open={!desktop && mobileOpen}
        onClose={() => setMobilePath(null)}
        rootClassName="admin-navigation-drawer"
        width={288}
      >
        {sidebar({ collapsed: false, onNavigate: () => setMobilePath(null) })}
      </Drawer>
    </>
  );
}

interface AdminConsoleLayoutProps {
  sidebar: (options: SidebarRenderOptions) => ReactNode;
  tools: ReactNode;
  children: ReactNode;
}

interface SidebarRenderOptions {
  collapsed: boolean;
  onNavigate?: () => void;
}
