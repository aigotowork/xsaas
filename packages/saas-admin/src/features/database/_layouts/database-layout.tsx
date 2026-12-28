/** @aiPurpose Keep database tool context complete while giving relationship exploration a compact page header. */
"use client";
import { clientAdminDatabaseExplorerMessages } from "@xsaas/app/generated/i18n/messages.ts";

import { Button, Drawer } from "antd";
import { useState, type ReactNode } from "react";
import { AdminPage } from "@xsaas/saas-admin/features/_layouts/admin-page.layout.tsx";
import type { AdminPageProps } from "@xsaas/saas-admin/features/_layouts/contracts.ts";
import { useMessages } from "@xsaas/i18n/client.ts";
import "./database-explorer-layout.scss";

/** @aiPurpose Arrange database identity, environment context and persistent tools. @aiUsage Only workspace mode discloses the resource context locally; other tools retain the full page context. */
export function DatabaseLayout({ title, description, breadcrumbs, context, workspace, children }: DatabaseLayoutProps) {
  const t = useMessages(clientAdminDatabaseExplorerMessages);
  const [contextOpen, setContextOpen] = useState(false);
  return (
    <div className="database-page" data-workspace={workspace} data-region="identity">
      <AdminPage title={title} description={workspace ? undefined : description} variant="workbench"
        breadcrumbs={workspace ? undefined : breadcrumbs}
        extra={workspace ? <Button aria-expanded={contextOpen} onClick={() => {
          setContextOpen(true);
        }}>{t.databaseContext()}</Button> : undefined}>
        <div className="database-tools">
          {!workspace && context}
          {children}
        </div>
      </AdminPage>
      <Drawer title={t.databaseContext()} open={contextOpen} onClose={() => {
        setContextOpen(false);
      }} width="var(--explorer-context-width)" rootClassName="database-context-drawer">
        <p>{description}</p>
        {context}
      </Drawer>
    </div>
  );
}

interface DatabaseLayoutProps {
  title: string;
  description: string;
  breadcrumbs: AdminPageProps["breadcrumbs"];
  context: ReactNode;
  workspace: boolean;
  children: ReactNode;
}
