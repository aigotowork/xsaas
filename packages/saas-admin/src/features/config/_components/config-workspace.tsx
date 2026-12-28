/** @aiPurpose Compose URL-addressable Ant Design configuration sections from safe server projections. */
"use client";
import { clientAdminConfigMessages } from "@xsaas/app/generated/i18n/messages.ts";

import { Alert, Button, Flex, Typography } from "antd";
import { AdminHelpPopover } from "../../_components/console/admin-help-popover";
import type { ConfigDiagnostics as SafeConfigDiagnostics } from "@xsaas/app/config/contracts.ts";
import type { FeatureOverrideChange, RuntimeFeatures } from "@xsaas/app/config/features/contracts.ts";
import { AntdTabs } from "@xsaas/ui/components/navigation/antd-tabs.tsx";
import { useMessages } from "@xsaas/i18n/client.ts";
import { useRouter } from "@xsaas/saas-client/runtime/navigation.tsx";
import type { ExternalResource } from "@xsaas/saas-server/modules/external-resources/index.ts";

import { CONFIG_SECTIONS, type ConfigSection } from "../sections";
import { ConfigDiagnostics } from "./config-diagnostics";
import { FeatureSwitches } from "./feature-switches";

/** @aiPurpose Render the standard console controls while retaining URL section state. @aiUsage Accept only safe diagnostics, feature states and bounded audit records from the authorized route. */
export function ConfigWorkspace({ section, diagnostics, features, history, resources }: ConfigWorkspaceProps) {
  const t = useMessages(clientAdminConfigMessages);
  const router = useRouter();
  const items = CONFIG_SECTIONS.map((key) => ({
    key,
    label: t.format(`sections.${key}`),
    children: key === section ? (
      <Flex vertical gap="large">
        {section === "switches" && (features ? <FeatureSwitches features={features} history={history} /> : (
          <Alert type="error" showIcon message={t.switches.unavailableTitle()} description={t.switches.unavailable()}
            action={<Button onClick={() => router.refresh()}>{t.switches.refresh()}</Button>} />
        ))}
        <ConfigDiagnostics diagnostics={diagnostics} section={section} resources={resources} />
      </Flex>
    ) : null,
  }));

  return (
    <>
      <AntdTabs tabListLabel={t.sections.label()} role="group" aria-label={t.sections.label()} activeKey={section} items={items} onChange={(key) => router.push(`/admin/config?section=${key}`)}
        tabBarExtraContent={<AdminHelpPopover title={t.format(`sections.${section}`)}><Typography.Paragraph>{t.format(`sectionHelp.${section}`)}</Typography.Paragraph></AdminHelpPopover>} />
    </>
  );
}

interface ConfigWorkspaceProps {
  section: ConfigSection;
  diagnostics: SafeConfigDiagnostics;
  features: RuntimeFeatures | null;
  history: FeatureOverrideChange[];
  resources: readonly ExternalResource[];
}
