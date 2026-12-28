/** @aiPurpose Coordinate one navigation draft, URL selection, movement, translation and durable save feedback. */
"use client";
import { clientAdminCmsMessages, clientAdminCmsToolsNavigationMessages, clientValidationMessages } from "@xsaas/app/generated/i18n/messages.ts";

import { useCallback, useMemo, useRef, useState } from "react";
import { App, Button } from "antd";
import { useQueryState } from "nuqs";
import { useAction } from "@xsaas/saas-client/runtime/action.ts";
import { useMessages } from "@xsaas/i18n/client.ts";
import { saveCmsNavigationTreeAction, translateNavTitleAction } from "@xsaas/app/generated/browser/cms.ts";
import { DEFAULT_LOCALE, ENABLED_LOCALES } from "@xsaas/app/config/i18n/config.ts";
import type { CmsNavigationKey } from "@xsaas/app/config/cms-collections.ts";
import type { CmsNavigationTreeResult } from "@xsaas/saas-server/modules/cms/navigation/index.ts";
import type { CmsCollectionListItem } from "@xsaas/saas-server/modules/cms/model/index.ts";
import { SITE_URL, CMS_MAX_NAVIGATION_NODES } from "@xsaas/app/config/constants.ts";
import { CMS_NAVIGATION_NODE_TYPES } from "@xsaas/saas-server/modules/cms/model/index.ts";
import { saveCmsNavigationTreeSchema } from "@xsaas/saas-server/modules/cms/schemas/navigation.schema.ts";
import { translateValidationKey } from "@xsaas/saas-server/contracts/validation-messages.ts";
import { useLeaveGuard } from "@xsaas/saas-client/hooks/use-leave-guard.ts";
import type { CmsIconSelection } from "./cms-icon-picker-dialog";
import { CmsNavigationNodePanel } from "./cms-navigation-node-panel";
import { CmsNavigationTree } from "./cms-navigation-tree";
import { CmsNavigationLayout } from "../_layouts/cms-navigation-layout";
import { CmsNavigationAddPageDialog, CmsNavigationFeedback, CmsNavigationToolbar } from "./cms-navigation-editor-blocks";
import { createTempId, flattenNavigationTree, getMoveTargetIds, getNavigationEditorView, moveNode, moveNodeAmongSiblings, moveNodeToRoot, removeNode, serializeEditableTree, toSavedNavigationItems, withNodeIcon, type CmsNavigationEditorNode, type DropPosition } from "./cms-navigation-tree-model";
import { useWarnAfterCmsWrite } from "../../../_components/zone-purge-warning";

/** @aiPurpose Supply server-read navigation data and configuration. @aiUsage Keep the existing tree and entry models intact across the lazy client boundary. */
export interface CmsNavigationManagerProps {
  entries: CmsCollectionListItem[];
  initialTree: CmsNavigationTreeResult;
  entryLocalesByEntryId: Record<string, string[]>;
  navigationKey: CmsNavigationKey;
  navigationLabel: string;
  basePath: string;
  collectionLabelSingular: string;
  initialEntryId?: string;
}

/** @aiPurpose Own the complete navigation editing workflow. @aiUsage Loaded by CmsNavigationManager; child Blocks consume explicit state and events. @aiBehavior Failed saves retain the draft and URL selection; successful saves adopt the canonical returned tree. */
export function CmsNavigationManagerImpl({ entries, initialTree, entryLocalesByEntryId, navigationKey,
  navigationLabel, basePath, collectionLabelSingular, initialEntryId }: CmsNavigationManagerProps) {
  const t = useMessages(clientAdminCmsToolsNavigationMessages);
  const cmsT = useMessages(clientAdminCmsMessages);
  const validationT = useMessages(clientValidationMessages);
  const { message } = App.useApp();
  const warnAfterCmsWrite = useWarnAfterCmsWrite();
  const [items, setItems] = useState<CmsNavigationEditorNode[]>(() => flattenNavigationTree(initialTree));
  const [savedSignature, setSavedSignature] = useState(() => JSON.stringify(toSavedNavigationItems(items)));
  const [selectedId, setSelectedId] = useQueryState("node");
  const [revealVersion, setRevealVersion] = useState(0);
  const [isAddPageDialogOpen, setIsAddPageDialogOpen] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string>();
  const [warningMessage, setWarningMessage] = useState<string>();
  const translateTargetNodeIdRef = useRef<string | null>(null);
  const editorView = useMemo(() => getNavigationEditorView({ items, selectedId, initialEntryId, basePath }), [items, selectedId, initialEntryId, basePath]);
  const { tree, rows, resolvedPaths, selectedNodeId, selectedNode, selectedDescendantCount,
    parentOptions, selectedSiblings, siblingIndex, panelResolvedPath } = editorView;
  const draftSignature = useMemo(() => JSON.stringify(toSavedNavigationItems(items)), [items]);
  const isDirty = draftSignature !== savedSignature;
  const hasUnsavedChanges = useCallback(() => isDirty, [isDirty]);
  useLeaveGuard({ enabled: hasUnsavedChanges, message: cmsT.unsavedChanges(),
    confirmTitle: cmsT.confirmTitle(), confirmLabel: cmsT.leaveEditor(), cancelLabel: cmsT.cancel() });
  const translatableLocales = ENABLED_LOCALES.filter((locale) => locale !== DEFAULT_LOCALE);
  const feedbackKey = `cms-navigation-save-${navigationKey}`;

  function selectNode(nodeId: string) {
    void setSelectedId(nodeId);
    setRevealVersion((current) => current + 1);
  }

  const { execute: saveNavigationTree, isExecuting: isSaving } = useAction(saveCmsNavigationTreeAction, {
    onError: ({ error }) => {
      const text = error.serverError?.message || t.saveError( { label: navigationLabel });
      setErrorMessage(text);
      void message.error({ key: feedbackKey, content: text });
    },
    onExecute: () => {
      void message.loading({ key: feedbackKey, content: t.saving( { label: navigationLabel }), duration: 0 });
    },
    onSuccess: ({ data }) => {
      if (!data) {
        const text = t.saveError( { label: navigationLabel });
        setErrorMessage(text);
        void message.error({ key: feedbackKey, content: text });
        return;
      }
      const nextItems = flattenNavigationTree(data);
      const selectedIndex = rows.findIndex((item) => item.id === selectedNodeId);
      const nextSelection = nextItems.find((item) => item.id === selectedNodeId)
        ?? (selectedNode?.entryId ? nextItems.find((item) => item.entryId === selectedNode.entryId) : undefined)
        ?? nextItems[selectedIndex] ?? nextItems[0];
      setItems(nextItems);
      setSavedSignature(JSON.stringify(toSavedNavigationItems(nextItems)));
      setErrorMessage(undefined);
      setWarningMessage(undefined);
      if (nextSelection) {
        selectNode(nextSelection.id);
      } else {
        void setSelectedId(null);
      }
      void message.success({ key: feedbackKey, content: t.saved( { label: navigationLabel }) });
      warnAfterCmsWrite(data);
    },
  });

  function updateNode({ nodeId, updater }: { nodeId: string; updater: (node: CmsNavigationEditorNode) => CmsNavigationEditorNode }) {
    if (!isSaving) {
      setItems((current) => current.map((node) => node.id === nodeId ? updater(node) : node));
    }
  }

  const { execute: translateTitle, isExecuting: isTranslatingTitle } = useAction(translateNavTitleAction, {
    onError: ({ error }) => {
      const text = error.serverError?.message || t.translateError();
      setErrorMessage(text);
      void message.error(text);
    },
    onSuccess: ({ data }) => {
      const nodeId = translateTargetNodeIdRef.current;
      if (!data || !nodeId) {
        return;
      }
      updateNode({ nodeId, updater: (node) => ({ ...node, titleTranslations: { ...(node.titleTranslations ?? {}), ...data.translations } }) });
      if (data.aiTranslated) {
        void message.success(t.translateSuccess());
      } else {
        setWarningMessage(t.translateUnavailable());
        void message.warning(t.translateUnavailable());
      }
    },
  });

  const assignedEntryIds = useMemo(() => new Set(items.map((node) => node.entryId).filter(Boolean)), [items]);
  const availableEntries = entries.filter((entry) => !assignedEntryIds.has(entry.id) || entry.id === selectedNode?.entryId);
  const unassignedEntries = entries.filter((entry) => !assignedEntryIds.has(entry.id));
  const entryStatusById = new Map(entries.map((entry) => [entry.id, entry.status]));
  const usedIcons = useMemo(() => {
    const iconsByKey = new Map<string, Omit<CmsIconSelection, "key">>();
    for (const node of items) {
      if (node.icon && node.iconBody) {
        iconsByKey.set(node.icon, { icon: node.iconBody, svg: node.iconSvg ?? iconsByKey.get(node.icon)?.svg });
      }
    }
    return Array.from(iconsByKey, ([key, used]) => ({ key, ...used }));
  }, [items]);

  function addGroup() {
    if (isSaving || items.length >= CMS_MAX_NAVIGATION_NODES) {
      return;
    }
    const node: CmsNavigationEditorNode = { id: createTempId(), parentId: null, nodeType: CMS_NAVIGATION_NODE_TYPES.GROUP,
      title: t.newGroup(), iconBody: null, entryId: null, slugSegment: null, sortOrder: tree.length };
    setItems([...items, node]);
    selectNode(node.id);
  }

  function addPage(entryId: string) {
    const entry = unassignedEntries.find((candidate) => candidate.id === entryId);
    if (!entry || isSaving || items.length >= CMS_MAX_NAVIGATION_NODES) {
      return;
    }
    const node: CmsNavigationEditorNode = { id: createTempId(), parentId: null, nodeType: CMS_NAVIGATION_NODE_TYPES.PAGE,
      title: entry.title, iconBody: null, entryId: entry.id, slugSegment: entry.slug, sortOrder: tree.length };
    setItems([...items, node]);
    selectNode(node.id);
    setIsAddPageDialogOpen(false);
  }

  function moveTreeNode(args: { draggedId: string; targetId: string; position: DropPosition }) {
    if (!isSaving) {
      setItems((current) => moveNode({ items: current, ...args }));
      selectNode(args.draggedId);
    }
  }

  function saveDraft() {
    if (isSaving || isTranslatingTitle) {
      return;
    }
    const parsed = saveCmsNavigationTreeSchema.safeParse({ navigationKey, items: toSavedNavigationItems(items) });
    if (!parsed.success) {
      const text = translateValidationKey(validationT.format, parsed.error.issues[0].message) || t.saveError( { label: navigationLabel });
      setErrorMessage(text);
      void message.error(text);
      return;
    }
    setErrorMessage(undefined);
    saveNavigationTree(parsed.data);
  }

  function handleTranslateTitle({ nodeId, title }: { nodeId: string; title: string }) {
    if (!isSaving && !isTranslatingTitle) {
      setErrorMessage(undefined);
      translateTargetNodeIdRef.current = nodeId;
      translateTitle({ title, sourceLocale: DEFAULT_LOCALE });
    }
  }

  function handlePickIcon({ nodeId, ...selection }: CmsIconSelection & { nodeId: string }) {
    updateNode({ nodeId, updater: (node) => withNodeIcon(node, selection) });
  }

  function handleMoveSibling(direction: "up" | "down") {
    if (selectedNodeId && !isSaving) {
      setItems((current) => moveNodeAmongSiblings({ items: current, nodeId: selectedNodeId, direction }));
      selectNode(selectedNodeId);
    }
  }

  function handleMoveParent(parentId: string | null) {
    if (selectedNodeId && !isSaving) {
      setItems((current) => parentId
        ? moveNode({ items: current, draggedId: selectedNodeId, targetId: parentId, position: "inside" })
        : moveNodeToRoot({ items: current, draggedId: selectedNodeId, position: "end" }));
      selectNode(selectedNodeId);
    }
  }

  function handleMoveToRoot(position: "start" | "end") {
    if (selectedNodeId && !isSaving) {
      setItems((current) => moveNodeToRoot({ items: current, draggedId: selectedNodeId, position }));
      selectNode(selectedNodeId);
    }
  }

  function handleRemoveSelectedNode() {
    if (selectedNodeId && !isSaving) {
      const next = serializeEditableTree(removeNode(tree, selectedNodeId).nextNodes);
      setItems(next);
      void setSelectedId(next[0]?.id ?? null);
    }
  }

  return <CmsNavigationLayout
    toolbar={<CmsNavigationToolbar
      isDirty={isDirty} isSaving={isSaving} isTranslating={isTranslatingTitle}
      canAddNode={items.length < CMS_MAX_NAVIGATION_NODES} unassignedEntryCount={unassignedEntries.length}
      nodeOptions={items.map((node) => ({ value: node.id, label: node.title }))} selectedNodeId={selectedNodeId}
      onAddGroup={addGroup} onAddPage={() => setIsAddPageDialogOpen(true)} onSave={saveDraft} onSelect={selectNode} />}
    feedback={<CmsNavigationFeedback errorMessage={errorMessage} warningMessage={warningMessage}
      missingEntry={initialEntryId && !items.some((node) => node.entryId === initialEntryId) ? {
        message: t.entryNotInTree(),
        action: unassignedEntries.some((entry) => entry.id === initialEntryId)
          ? <Button disabled={isSaving || items.length >= CMS_MAX_NAVIGATION_NODES} onClick={() => addPage(initialEntryId)}>{t.addPage()}</Button>
          : undefined,
      } : null} />}
    tree={<CmsNavigationTree nodes={tree} selectedNodeId={selectedNodeId} revealVersion={revealVersion} resolvedPaths={resolvedPaths}
      navigationLabel={navigationLabel} isSaving={isSaving} entryStatusById={entryStatusById}
      entryLocalesByEntryId={entryLocalesByEntryId} translatableLocales={translatableLocales}
      onSelect={selectNode} onMove={moveTreeNode} onCanMove={({ draggedId, targetId }) => getMoveTargetIds({ items, nodeId: draggedId }).has(targetId)} />}
    panel={<CmsNavigationNodePanel key={selectedNodeId} selectedNode={selectedNode} entries={entries}
      availableEntries={availableEntries} collectionLabelSingular={collectionLabelSingular}
      translatableLocales={translatableLocales} isTranslatingTitle={isTranslatingTitle} disabled={isSaving} cancelLabel={cmsT.cancel()}
      panelResolvedPath={panelResolvedPath} panelResolvedAbsoluteUrl={panelResolvedPath ? `${SITE_URL}${panelResolvedPath}` : null}
      selectedDescendantCount={selectedDescendantCount} usedIcons={usedIcons} parentOptions={parentOptions}
      canMoveUp={siblingIndex > 0} canMoveDown={siblingIndex >= 0 && siblingIndex < selectedSiblings.length - 1}
      onUpdateNode={updateNode} onTranslateTitle={handleTranslateTitle} onPickIcon={handlePickIcon}
      onMoveSibling={handleMoveSibling} onMoveParent={handleMoveParent} onMoveToRoot={handleMoveToRoot}
      onRemoveSelectedNode={handleRemoveSelectedNode} />}
    dialogs={<CmsNavigationAddPageDialog open={isAddPageDialogOpen}
      collectionLabelSingular={collectionLabelSingular} navigationLabel={navigationLabel} entries={unassignedEntries}
      onCancel={() => setIsAddPageDialogOpen(false)} onSelect={addPage} disabled={isSaving} />} />;
}
