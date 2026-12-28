/** @aiPurpose Keep navigation toolbar, feedback and modal composition outside the draft coordinator. */
"use client";
import { clientAdminCmsMessages, clientAdminCmsToolsNavigationMessages } from "@xsaas/app/generated/i18n/messages.ts";

import type { ReactNode } from "react";
import { Alert, Badge, Button, Modal, Select, Tag } from "antd";
import { useMessages } from "@xsaas/i18n/client.ts";
import type { CmsCollectionListItem } from "@xsaas/saas-server/modules/cms/model/index.ts";
import { getCmsStatusLabel } from "../../../_components/cms-entry-status-badge";

/** @aiPurpose Present navigation actions and draft state. @aiUsage Keep event ownership in the manager. */
export function CmsNavigationToolbar({
  isDirty,
  isSaving,
  isTranslating,
  canAddNode,
  unassignedEntryCount,
  nodeOptions,
  selectedNodeId,
  onAddGroup,
  onAddPage,
  onSave,
  onSelect,
}: CmsNavigationToolbarProps) {
  const t = useMessages(clientAdminCmsToolsNavigationMessages);
  return <div className="flex flex-wrap items-center gap-2">
    <Button onClick={onAddGroup} disabled={isSaving || !canAddNode}>{t.addGroup()}</Button>
    <Badge count={unassignedEntryCount}>
      <Button onClick={onAddPage} disabled={isSaving || !canAddNode || unassignedEntryCount === 0}>{t.addPage()}</Button>
    </Badge>
    <Button type="primary" aria-label={t.save()} onClick={onSave} loading={isSaving} disabled={!isDirty || isSaving || isTranslating}>{t.save()}</Button>
    <Tag color={isDirty ? "warning" : "success"}>{isDirty ? t.unsaved() : t.noChanges()}</Tag>
    <Select showSearch optionFilterProp="label" aria-label={t.locateNode()} placeholder={t.locateNode()}
      value={selectedNodeId ?? undefined} onSelect={onSelect} className="w-full sm:w-64" options={nodeOptions} />
  </div>;
}

/** @aiPurpose Show save and initial-entry feedback without coupling it to draft state. @aiUsage Use inside the owning management screen under AdminConsoleProvider and locale messages. */
export function CmsNavigationFeedback({ errorMessage, warningMessage, missingEntry }: CmsNavigationFeedbackProps) {
  return <>
    {errorMessage && <Alert type="error" showIcon message={errorMessage} />}
    {warningMessage && <Alert type="warning" showIcon message={warningMessage} />}
    {missingEntry && <Alert type="info" showIcon message={missingEntry.message} action={missingEntry.action} />}
  </>;
}

/** @aiPurpose Keep the entry picker modal as a focused navigation block. @aiUsage Use inside the owning management screen under AdminConsoleProvider and locale messages. */
export function CmsNavigationAddPageDialog({
  open,
  collectionLabelSingular,
  navigationLabel,
  entries,
  onCancel,
  onSelect,
  disabled,
}: CmsNavigationAddPageDialogProps) {
  const t = useMessages(clientAdminCmsToolsNavigationMessages);
  const cmsT = useMessages(clientAdminCmsMessages);
  const searchLabel = t.searchEntries( { collection: collectionLabelSingular });
  return <Modal title={t.addPageTitle()} open={open} onCancel={onCancel} footer={null}>
    <p>{t.addPageDescription( { collection: collectionLabelSingular, navigation: navigationLabel })}</p>
    <Select showSearch optionFilterProp="label" value={null} className="w-full" aria-label={searchLabel}
      placeholder={searchLabel} onChange={onSelect} disabled={disabled}
      options={entries.map((entry) => ({ value: entry.id, label: `${entry.title} /${entry.slug} · ${getCmsStatusLabel({ status: entry.status, translate: cmsT.format })}` }))}
      notFoundContent={entries.length > 0 ? t.noMatchingEntries( { collection: collectionLabelSingular }) : t.createEntryFirst( { collection: collectionLabelSingular })} />
  </Modal>;
}

interface CmsNavigationToolbarProps {
  isDirty: boolean;
  isSaving: boolean;
  isTranslating: boolean;
  canAddNode: boolean;
  unassignedEntryCount: number;
  nodeOptions: { value: string; label: string }[];
  selectedNodeId: string | null;
  onAddGroup: () => void;
  onAddPage: () => void;
  onSave: () => void;
  onSelect: (nodeId: string) => void;
}

interface CmsNavigationFeedbackProps {
  errorMessage?: string;
  warningMessage?: string;
  missingEntry: { message: string; action?: ReactNode } | null;
}

interface CmsNavigationAddPageDialogProps {
  open: boolean;
  collectionLabelSingular: string;
  navigationLabel: string;
  entries: CmsCollectionListItem[];
  onCancel: () => void;
  onSelect: (entryId: string) => void;
  disabled: boolean;
}
