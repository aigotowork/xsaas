/** @aiPurpose Keep the established database tools and lazily load the relationship workspace. */
"use client";
import { clientAdminDatabaseMessages } from "@xsaas/app/generated/i18n/messages.ts";

import { Alert, Space } from "antd";
import { parseAsStringLiteral, useQueryState } from "nuqs";
import { lazy, Suspense, type ReactNode } from "react";
import type { AdminPageProps } from "@xsaas/saas-admin/features/_layouts/contracts.ts";
import { AntdTabs } from "@xsaas/ui/components/navigation/antd-tabs.tsx";
import { DatabaseLayout } from "../_layouts/database-layout";

import { useMessages } from "@xsaas/i18n/client.ts";
import type { DatabaseScenario, DatabaseTableDescription, DatabaseQueryGraph, DatabaseSchemaGraph } from "@xsaas/saas-server/modules/administration/database-inspector/index.ts";

import { DatabaseStudio } from "../studio.client.tsx";
import { DatabaseDictionary } from "./database-dictionary";
import { DatabaseScenarios } from "./database-scenarios";

const inspectionViews = ["studio", "dictionary", "scenarios", "explore"] as const;
const DatabaseExplorer = lazy(() => import("./explorer/database-explorer").then((module) => ({ default: module.DatabaseExplorer })));

/** @aiPurpose Preserve tool state and Studio hash behavior across inspector tabs. @aiUsage Pass the server-provided dictionary, scenario directory and graph catalogues inside the existing admin provider. */
export function DatabaseInspector({ dictionary, scenarios, schemaGraph, scenarioGraphs, title, description, breadcrumbs, context }: DatabaseInspectorProps) {
  const t = useMessages(clientAdminDatabaseMessages);
  const [view, setView] = useQueryState("inspector", parseAsStringLiteral(inspectionViews).withDefault("studio"));

  return (
    <DatabaseLayout title={title} description={description} breadcrumbs={breadcrumbs} context={context} workspace={view === "explore"}>
    <AntdTabs
      tabListLabel={t.views()}
      className="database-tool-tabs"
      aria-label={t.views()}
      activeKey={view}
      destroyOnHidden={false}
      onChange={(value) => {
        if (value === "studio" || value === "dictionary" || value === "scenarios" || value === "explore") {
          void setView(value);
        }
      }}
      items={[
        {
          key: "studio", label: t.studio(), forceRender: true,
          children: <Space direction="vertical" size="middle" className="w-full">
            <Alert type="warning" showIcon message={t.noticeTitle()} description={t.notice()} />
            <DatabaseStudio />
          </Space>,
        },
        { key: "dictionary", label: t.dictionary(), forceRender: true, children: <DatabaseDictionary tables={dictionary} /> },
        { key: "scenarios", label: t.scenarios(), forceRender: true, children: <DatabaseScenarios scenarios={scenarios} /> },
        { key: "explore", label: t.explore(), children: <Suspense fallback={null}><DatabaseExplorer scenarios={scenarios} schemaGraph={schemaGraph} scenarioGraphs={scenarioGraphs} /></Suspense> },
      ]}
    />
    </DatabaseLayout>
  );
}

interface DatabaseInspectorProps {
  title: string;
  description: string;
  breadcrumbs: AdminPageProps["breadcrumbs"];
  context: ReactNode;
  dictionary: DatabaseTableDescription[];
  scenarios: DatabaseScenario[];
  schemaGraph: DatabaseSchemaGraph;
  scenarioGraphs: Record<string, DatabaseQueryGraph>;
}
