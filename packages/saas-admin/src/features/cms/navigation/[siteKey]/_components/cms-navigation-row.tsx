/** @aiPurpose Present navigation node facts using the public icon renderer and Ant Design status presentation. */
"use client";
import { clientAdminCmsMessages, clientAdminCmsToolsNavigationMessages } from "@xsaas/app/generated/i18n/messages.ts";

import type { Locale } from "@xsaas/app/config/i18n/config.ts";
import { useMessages } from "@xsaas/i18n/client.ts";
import { CMS_NAVIGATION_NODE_TYPES, CMS_ENTRY_STATUS } from "@xsaas/saas-server/modules/cms/model/index.ts";
import { CmsNavigationNodeIcon } from "@xsaas/ui/components/content/cms-navigation-node-icon.tsx";

import { CmsEntryStatusBadge, getCmsStatusLabel } from "../../../_components/cms-entry-status-badge";
import { LocaleCoverageBadges } from "../../../_components/locale-coverage-badges";
import type { CmsNavigationEditorNode } from "./cms-navigation-tree-model";

/** @aiPurpose Explain when a linked entry will be absent from public navigation. @aiUsage Pass the linked entry status; published rows need no warning badge. */
export function CmsNavigationEntryStatusBadge({ status }: { status: string | null }) {
  const t = useMessages(clientAdminCmsToolsNavigationMessages);
  const statusT = useMessages(clientAdminCmsMessages);
  if (!status || status === CMS_ENTRY_STATUS.PUBLISHED) {
    return null;
  }
  return <CmsEntryStatusBadge status={status} title={t.hiddenStatusHint( { status: getCmsStatusLabel({ status, translate: statusT.format }) })} />;
}

/** @aiPurpose Describe one node without owning selection or drag state. @aiUsage Render inside the Ant Design tree title. */
export function CmsNavigationRow({ node, resolvedPath, entryStatus, translatableLocales, translatedLocales }: CmsNavigationRowProps) {
  const t = useMessages(clientAdminCmsToolsNavigationMessages);
  return <div id={`cms-navigation-node-${node.id}`} className="cms-navigation-row">
    <CmsNavigationNodeIcon iconBody={node.iconBody} nodeType={node.nodeType} iconColor={node.iconColor} className="cms-navigation-row-icon" />
    <div className="cms-navigation-row-label">
      <span className="cms-navigation-row-title">{node.title}</span>
      <p className="cms-navigation-row-path">{node.nodeType === CMS_NAVIGATION_NODE_TYPES.PAGE || node.slugSegment
        ? resolvedPath ?? t.pathAfterSave() : t.groupWithoutSegment()}</p>
    </div>
    <div className="cms-navigation-row-status">
      <CmsNavigationEntryStatusBadge status={entryStatus} />
      {translatableLocales.length > 0 && <LocaleCoverageBadges translatedLocales={translatedLocales} />}
    </div>
  </div>;
}

interface CmsNavigationRowProps {
  node: CmsNavigationEditorNode;
  resolvedPath: string | null;
  entryStatus: string | null;
  translatableLocales: Locale[];
  translatedLocales: Set<Locale>;
}
