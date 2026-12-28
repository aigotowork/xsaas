/** @aiPurpose Present node content, structure, icon and locale editing through explicit navigation events. */
"use client";
import { clientAdminCmsToolsColorsMessages, clientAdminCmsToolsMessages, clientAdminCmsToolsPanelMessages } from "@xsaas/app/generated/i18n/messages.ts";

import { useState } from "react";
import { Button, Card, ColorPicker, Empty, Form, Input, Modal, Select, Tabs, Tag, Tooltip } from "antd";
import { MoveDownIcon as ArrowDown, MoveUpIcon as ArrowUp, BlockIcon as Ban, ConfirmIcon as Check, CopyIcon as Copy, DeleteIcon as Trash2 } from "@xsaas/ui/assets/families/icons/actions.ts";
import { ExternalDestinationIcon as ExternalLink } from "@xsaas/ui/assets/families/icons/navigation.ts";
import { parseAsStringLiteral, useQueryState } from "nuqs";
import { LOCALE_LABELS, type Locale } from "@xsaas/app/config/i18n/config.ts";
import { useMessages } from "@xsaas/i18n/client.ts";
import { ICON_COLOR_HELP, iconFollowsCurrentColor } from "@xsaas/ui/components/content/cms-icon.tsx";
import { CmsNavigationNodeIcon } from "@xsaas/ui/components/content/cms-navigation-node-icon.tsx";
import { useAdminCopy } from "@xsaas/saas-admin/features/_components/console/use-admin-copy.ts";
import { LocaleFlag } from "@xsaas/saas-client/features/shared/preferences/locale-flag.tsx";
import type { CmsCollectionListItem } from "@xsaas/saas-server/modules/cms/model/index.ts";
import { CMS_COLOR_MAX_LENGTH, CMS_NAVIGATION_TITLE_MAX_LENGTH, SLUG_MAX_LENGTH } from "@xsaas/app/config/constants.ts";
import { CMS_NAVIGATION_NODE_TYPES } from "@xsaas/saas-server/modules/cms/model/index.ts";
import { withNodeIcon, type CmsNavigationEditorNode } from "./cms-navigation-tree-model";
import { CmsNavigationEntryStatusBadge } from "./cms-navigation-row";
import { CmsIconPicker } from "./cms-icon-picker";
import type { CmsIconSelection } from "./cms-icon-picker-dialog";

const PANEL_TABS = ["content", "style", "locales"] as const;
const DEFAULT_NAV_ICON_COLOR = "#64748b";
const NAV_ICON_COLOR_PRESETS = [
  { label: "slate", value: "#64748b" }, { label: "red", value: "#ef4444" },
  { label: "orange", value: "#f97316" }, { label: "amber", value: "#f59e0b" },
  { label: "emerald", value: "#10b981" }, { label: "sky", value: "#0ea5e9" },
  { label: "violet", value: "#8b5cf6" }, { label: "pink", value: "#ec4899" },
] as const;

/** @aiPurpose Edit the selected node while the manager remains the only draft owner. @aiUsage Supply allowed parents, movement capabilities and update events derived from the original tree model. */
export function CmsNavigationNodePanel(props: CmsNavigationNodePanelProps) {
  const { selectedNode: node, disabled, onUpdateNode } = props;
  const t = useMessages(clientAdminCmsToolsPanelMessages);
  const [activeTab, setActiveTab] = useQueryState("panel", parseAsStringLiteral(PANEL_TABS).withDefault("content"));
  const [isIconPickerOpen, setIsIconPickerOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const { copy, hasCopied } = useAdminCopy();
  if (!node) {
    return <Card><Empty description={<><p>{t.emptyTitle()}</p><p>{t.emptyDescription()}</p></>} /></Card>;
  }
  const isPage = node.nodeType === CMS_NAVIGATION_NODE_TYPES.PAGE;
  const linkedEntry = props.entries.find((entry) => entry.id === node.entryId);
  const displayTitle = node.title || t.untitled();
  const translatedCount = props.translatableLocales.filter((locale) => node.titleTranslations?.[locale]?.trim()).length;
  const tab = props.translatableLocales.length === 0 && activeTab === "locales" ? "content" : activeTab;

  return <Card className="cms-navigation-node-panel" title={<div className="cms-navigation-panel-heading">
    <Button disabled={disabled} aria-label={t.changeIcon()} onClick={() => setIsIconPickerOpen(true)}
      icon={<CmsNavigationNodeIcon iconBody={node.iconBody} nodeType={node.nodeType} iconColor={node.iconColor} className="size-4" />} />
    <span className="cms-navigation-panel-title">{displayTitle}</span><Tag>{isPage ? t.page() : t.group()}</Tag>
    <CmsNavigationEntryStatusBadge status={linkedEntry?.status ?? null} />
  </div>} extra={<Button type="text" danger disabled={disabled} aria-label={t.deleteNode()}
    icon={<Trash2 size={16} />} onClick={() => setDeleteOpen(true)} />}>
    <div className="flex flex-col gap-4">
      <Form component={false} layout="vertical">
        <Form.Item label={t.parent()} htmlFor="nav-node-parent">
          <Select id="nav-node-parent" showSearch optionFilterProp="label" value={node.parentId ?? ""} disabled={disabled}
            options={[{ value: "", label: t.root() }, ...props.parentOptions]} onChange={(parentId: string) => props.onMoveParent(parentId || null)} />
        </Form.Item>
      </Form>
      <div className="flex flex-wrap gap-2">
        <Button size="small" icon={<ArrowUp size={14} />} disabled={disabled || !props.canMoveUp} onClick={() => props.onMoveSibling("up")}>{t.moveUp()}</Button>
        <Button size="small" icon={<ArrowDown size={14} />} disabled={disabled || !props.canMoveDown} onClick={() => props.onMoveSibling("down")}>{t.moveDown()}</Button>
        <Button size="small" disabled={disabled} onClick={() => props.onMoveToRoot("start")}>{t.rootFirst()}</Button>
        <Button size="small" disabled={disabled} onClick={() => props.onMoveToRoot("end")}>{t.rootLast()}</Button>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {props.panelResolvedPath
          ? <code className="min-w-0 break-all">{props.panelResolvedPath}</code>
          : <span className="min-w-0 break-words">{isPage ? t.saveForCanonicalPath() : t.noGroupUrl()}</span>}
        {props.panelResolvedAbsoluteUrl && <>
          <Button size="small" aria-label={t.copyPublicUrl()} title={t.copyPublicUrl()} icon={hasCopied ? <Check size={14} /> : <Copy size={14} />}
            onClick={() => {
              if (props.panelResolvedAbsoluteUrl) {
                void copy({ value: props.panelResolvedAbsoluteUrl });
              }
            }} />
          <Button size="small" aria-label={t.openPublicUrl()} title={t.openPublicUrl()}
            href={props.panelResolvedAbsoluteUrl} target="_blank" rel="noopener noreferrer" icon={<ExternalLink size={14} />} />
        </>}
      </div>
      <Tabs activeKey={tab} onChange={(key) => {
        const nextTab = PANEL_TABS.find((value) => value === key);
        if (nextTab) {
          void setActiveTab(nextTab);
        }
      }} items={[
        { key: "content", label: t.content(), children: <CmsNavigationContentFields node={node} disabled={disabled}
          entries={props.entries} availableEntries={props.availableEntries} collectionLabelSingular={props.collectionLabelSingular} onUpdateNode={onUpdateNode} /> },
        { key: "style", label: t.style(), children: <CmsNavigationStyleFields node={node} disabled={disabled}
          onOpenIconPicker={() => setIsIconPickerOpen(true)} onUpdateNode={onUpdateNode} /> },
        ...(props.translatableLocales.length > 0 ? [{ key: "locales", label: <>{t.locales()} <Tag>{translatedCount}/{props.translatableLocales.length}</Tag></>,
          children: <CmsNavigationLocaleFields node={node} disabled={disabled} translatableLocales={props.translatableLocales}
            isTranslatingTitle={props.isTranslatingTitle} onTranslateTitle={props.onTranslateTitle} onUpdateNode={onUpdateNode} /> }] : []),
      ]} />
    </div>
    <Modal title={t.deleteTitle( { title: displayTitle })} open={deleteOpen} onCancel={() => setDeleteOpen(false)}
      okText={t.delete()} cancelText={props.cancelLabel} okButtonProps={{ danger: true, disabled }}
      onOk={() => {
        if (!disabled) {
          props.onRemoveSelectedNode();
          setDeleteOpen(false);
        }
      }}>
      <p>{props.selectedDescendantCount > 0 ? t.deleteNestedDescription( { count: props.selectedDescendantCount }) : t.deleteDescription()}</p>
    </Modal>
    <CmsIconPicker open={isIconPickerOpen && !disabled} onOpenChange={setIsIconPickerOpen} usedIcons={props.usedIcons}
      onSelect={(selection) => props.onPickIcon({ nodeId: node.id, ...selection })} />
  </Card>;
}

function CmsNavigationContentFields({ node, disabled, entries, availableEntries, collectionLabelSingular, onUpdateNode }: ContentFieldsProps) {
  const t = useMessages(clientAdminCmsToolsPanelMessages);
  const isPage = node.nodeType === CMS_NAVIGATION_NODE_TYPES.PAGE;
  const linkedEntry = entries.find((entry) => entry.id === node.entryId);
  return <Form component={false} layout="vertical" disabled={disabled}>
    <Form.Item label={t.title()} htmlFor="nav-node-title">
      <Input id="nav-node-title" value={node.title} maxLength={CMS_NAVIGATION_TITLE_MAX_LENGTH}
        onChange={(event) => onUpdateNode({ nodeId: node.id, updater: (current) => ({ ...current, title: event.target.value }) })} />
    </Form.Item>
    {isPage && <Form.Item label={t.linkedCollection( { collection: collectionLabelSingular })} htmlFor="nav-node-entry" extra={linkedEntry ? `/${linkedEntry.slug}` : undefined}>
      <Select id="nav-node-entry" showSearch optionFilterProp="label" value={node.entryId ?? undefined}
        placeholder={t.selectEntry( { collection: collectionLabelSingular })}
        options={availableEntries.map((entry) => ({ value: entry.id, label: entry.title }))} onChange={(entryId: string) => {
          const entry = entries.find((candidate) => candidate.id === entryId);
          onUpdateNode({ nodeId: node.id, updater: (current) => ({ ...current, entryId,
            title: current.title || entry?.title || current.title, slugSegment: current.slugSegment || entry?.slug || null }) });
        }} />
    </Form.Item>}
    <Form.Item label={isPage ? t.slugSegment() : t.groupUrlSegment()} htmlFor="nav-node-slug" extra={isPage ? t.pageSegmentHelp() : t.groupSegmentHelp()}>
      <Input id="nav-node-slug" value={node.slugSegment ?? ""} maxLength={SLUG_MAX_LENGTH}
        placeholder={isPage ? t.pageSegmentPlaceholder() : t.groupSegmentPlaceholder()}
        onChange={(event) => onUpdateNode({ nodeId: node.id, updater: (current) => ({ ...current, slugSegment: event.target.value }) })} />
    </Form.Item>
  </Form>;
}

function CmsNavigationStyleFields({ node, disabled, onOpenIconPicker, onUpdateNode }: StyleFieldsProps) {
  const t = useMessages(clientAdminCmsToolsPanelMessages);
  const colorsT = useMessages(clientAdminCmsToolsColorsMessages);
  const colorHelpT = useMessages(clientAdminCmsToolsMessages);
  const canRecolor = !node.iconBody || iconFollowsCurrentColor(node.iconBody);
  function setIconColor(value: string | null) {
    onUpdateNode({ nodeId: node.id, updater: (current) => ({ ...current, iconColor: value }) });
  }
  return <Form component={false} layout="vertical">
    <Form.Item label={t.icon()} extra={node.icon ? t.iconShownPublicly() : t.pickIconHelp()}>
      <div className="flex flex-wrap items-center gap-2">
        <CmsNavigationNodeIcon iconBody={node.iconBody} nodeType={node.nodeType} iconColor={node.iconColor} className="size-5" />
        <code className="min-w-0 break-all">{node.icon ?? t.defaultIcon()}</code>
        <Button disabled={disabled} onClick={onOpenIconPicker}>{node.icon ? t.change() : t.choose()}</Button>
        {node.icon && <Button danger disabled={disabled} aria-label={t.removeIcon()} icon={<Trash2 size={16} />}
          onClick={() => onUpdateNode({ nodeId: node.id, updater: (current) => withNodeIcon(current, null) })} />}
      </div>
    </Form.Item>
    <Form.Item label={t.iconColor()} htmlFor="nav-icon-color" extra={colorHelpT.format(canRecolor ? ICON_COLOR_HELP.recolorable : ICON_COLOR_HELP.selfPainted)}>
      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap gap-2">
          <Tooltip title={t.defaultNodeColorTitle()}><Button disabled={disabled || !canRecolor} aria-label={t.defaultNodeColor()}
            icon={<Ban size={14} />} onClick={() => setIconColor(null)} /></Tooltip>
          {NAV_ICON_COLOR_PRESETS.map((preset) => <Tooltip key={preset.value} title={colorsT.format(preset.label)}>
            <Button shape="circle" size="small" disabled={disabled || !canRecolor} aria-label={colorsT.format(preset.label)}
              aria-pressed={node.iconColor?.toLowerCase() === preset.value} style={{ backgroundColor: preset.value }}
              icon={node.iconColor?.toLowerCase() === preset.value ? <Check size={14} /> : undefined} onClick={() => setIconColor(preset.value)} />
          </Tooltip>)}
        </div>
        <div className="flex items-center gap-2">
          <ColorPicker value={node.iconColor ?? null} disabled={disabled || !canRecolor} allowClear disabledAlpha
            onClear={() => setIconColor(null)} onChange={(color) => setIconColor(color.toHexString())} />
          <Input id="nav-icon-color" value={node.iconColor ?? ""} maxLength={CMS_COLOR_MAX_LENGTH} disabled={disabled || !canRecolor}
            placeholder={t.iconColorPlaceholder( { color: DEFAULT_NAV_ICON_COLOR })} onChange={(event) => setIconColor(event.target.value || null)} />
        </div>
      </div>
    </Form.Item>
  </Form>;
}

function CmsNavigationLocaleFields({ node, disabled, translatableLocales, isTranslatingTitle, onTranslateTitle, onUpdateNode }: LocaleFieldsProps) {
  const t = useMessages(clientAdminCmsToolsPanelMessages);
  return <div className="flex flex-col gap-3">
    <p>{node.nodeType === CMS_NAVIGATION_NODE_TYPES.PAGE ? t.pageLocaleHelp() : t.groupLocaleHelp()}</p>
    <Button loading={isTranslatingTitle} disabled={disabled || isTranslatingTitle || !node.title.trim()}
      onClick={() => onTranslateTitle({ nodeId: node.id, title: node.title })}>{t.translate()}</Button>
    <Form component={false} layout="vertical" disabled={disabled || isTranslatingTitle}>
      {translatableLocales.map((locale) => <Form.Item key={locale} htmlFor={`nav-title-${locale}`}
        label={<><LocaleFlag locale={locale} /> {LOCALE_LABELS[locale]} {node.titleTranslations?.[locale]?.trim() ? <Check size={14} /> : <Tag color="warning">{t.fallsBack()}</Tag>}</>}>
        <Input id={`nav-title-${locale}`} value={node.titleTranslations?.[locale] ?? ""} maxLength={CMS_NAVIGATION_TITLE_MAX_LENGTH}
          placeholder={node.title} onChange={(event) => onUpdateNode({ nodeId: node.id, updater: (current) => ({ ...current,
            titleTranslations: { ...(current.titleTranslations ?? {}), [locale]: event.target.value } }) })} />
      </Form.Item>)}
    </Form>
  </div>;
}

interface NodeFieldsProps {
  node: CmsNavigationEditorNode;
  disabled: boolean;
  onUpdateNode: (args: { nodeId: string; updater: (node: CmsNavigationEditorNode) => CmsNavigationEditorNode }) => void;
}
interface ContentFieldsProps extends NodeFieldsProps {
  entries: CmsCollectionListItem[];
  availableEntries: CmsCollectionListItem[];
  collectionLabelSingular: string;
}
interface StyleFieldsProps extends NodeFieldsProps {
  onOpenIconPicker: () => void;
}
interface LocaleFieldsProps extends NodeFieldsProps {
  translatableLocales: Locale[];
  isTranslatingTitle: boolean;
  onTranslateTitle: (args: { nodeId: string; title: string }) => void;
}
interface CmsNavigationNodePanelProps {
  selectedNode: CmsNavigationEditorNode | null;
  entries: CmsCollectionListItem[];
  availableEntries: CmsCollectionListItem[];
  collectionLabelSingular: string;
  translatableLocales: Locale[];
  isTranslatingTitle: boolean;
  disabled: boolean;
  cancelLabel: string;
  panelResolvedPath: string | null;
  panelResolvedAbsoluteUrl: string | null;
  selectedDescendantCount: number;
  usedIcons: CmsIconSelection[];
  parentOptions: { value: string; label: string }[];
  canMoveUp: boolean;
  canMoveDown: boolean;
  onUpdateNode: NodeFieldsProps["onUpdateNode"];
  onTranslateTitle: LocaleFieldsProps["onTranslateTitle"];
  onPickIcon: (args: CmsIconSelection & { nodeId: string }) => void;
  onRemoveSelectedNode: () => void;
  onMoveSibling: (direction: "up" | "down") => void;
  onMoveParent: (parentId: string | null) => void;
  onMoveToRoot: (position: "start" | "end") => void;
}
