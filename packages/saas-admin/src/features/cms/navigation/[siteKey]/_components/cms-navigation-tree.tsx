/** @aiPurpose Adapt Ant Design tree gestures to the original navigation movement contract. */
"use client";
import { clientAdminCmsToolsNavigationMessages } from "@xsaas/app/generated/i18n/messages.ts";

import { Card, Empty, Tree } from "antd";
import { useEffect, useMemo, useRef, useState, type ComponentRef } from "react";
import type { DataNode } from "antd/es/tree";
import type { Locale } from "@xsaas/app/config/i18n/config.ts";
import { useMessages } from "@xsaas/i18n/client.ts";
import type { CmsCollectionListItem } from "@xsaas/saas-server/modules/cms/model/index.ts";
import { CmsNavigationRow } from "./cms-navigation-row";
import { getFlattenedVisibleRows, getNavigationAncestorIds, getRowTranslatedLocales, type buildEditableTree, type DropPosition } from "./cms-navigation-tree-model";

/** @aiPurpose Render an accessible tree with controlled selection and native Ant Design drag/drop. @aiUsage Keep movement decisions and node state in the manager. */
export function CmsNavigationTree({ nodes, selectedNodeId, revealVersion, resolvedPaths, entryStatusById, entryLocalesByEntryId,
  translatableLocales, navigationLabel, isSaving, onSelect, onMove, onCanMove }: CmsNavigationTreeProps) {
  const t = useMessages(clientAdminCmsToolsNavigationMessages);
  const treeRef = useRef<ComponentRef<typeof Tree>>(null);
  const rows = useMemo(() => getFlattenedVisibleRows(nodes), [nodes]);
  const [expandedKeys, setExpandedKeys] = useState(() => rows.map((row) => row.id));
  const ancestors = useMemo(() => selectedNodeId
    ? getNavigationAncestorIds({ items: rows, nodeId: selectedNodeId }) : [], [rows, selectedNodeId]);
  const ancestorPath = ancestors.join("/");
  useEffect(() => {
    setExpandedKeys((current) => {
      const existing = new Set(rows.map((row) => row.id));
      const next = Array.from(new Set([...current.filter((key) => existing.has(key)), ...ancestors]));
      return next.length === current.length && next.every((key, index) => key === current[index]) ? current : next;
    });
  }, [rows, ancestors, revealVersion]);
  useEffect(() => {
    if (!selectedNodeId) {
      return;
    }
    const frame = requestAnimationFrame(() => {
      treeRef.current?.scrollTo({ key: selectedNodeId });
      document.getElementById(`cms-navigation-node-${selectedNodeId}`)?.scrollIntoView({ block: "nearest" });
    });
    return () => cancelAnimationFrame(frame);
  }, [selectedNodeId, ancestorPath, revealVersion]);
  return <Card className="cms-navigation-tree-card" title={t.treeTitle( { label: navigationLabel })}>
    <p className="cms-navigation-tree-instructions">{t.dragInstructions()}</p>
    <div className="cms-navigation-tree-scroll" role="region" aria-label={t.treeTitle( { label: navigationLabel })} tabIndex={0}>
    {nodes.length === 0 ? <Empty description={t.emptyTree()} /> : <Tree ref={treeRef} blockNode
      expandedKeys={expandedKeys} onExpand={(keys) => setExpandedKeys(keys.map(String))}
      treeData={buildTreeData({ nodes, selectedNodeId, resolvedPaths, entryStatusById, entryLocalesByEntryId, translatableLocales })} selectedKeys={selectedNodeId ? [selectedNodeId] : []} draggable={!isSaving}
      onSelect={(keys) => {
        if (keys[0] !== undefined) {
          onSelect(String(keys[0]));
        }
      }}
      allowDrop={({ dragNode, dropNode }) => !isSaving && onCanMove({ draggedId: String(dragNode.key), targetId: String(dropNode.key) })}
      onDrop={(info) => {
        const index = Number(info.node.pos.split("-").at(-1));
        const position = !info.dropToGap ? "inside" : info.dropPosition - index < 0 ? "before" : "after";
        onMove({ draggedId: String(info.dragNode.key), targetId: String(info.node.key), position });
      }} />}
    </div>
  </Card>;
}

function buildTreeData({ nodes, selectedNodeId, resolvedPaths, entryStatusById, entryLocalesByEntryId, translatableLocales }: Pick<CmsNavigationTreeProps,
  "nodes" | "selectedNodeId" | "resolvedPaths" | "entryStatusById" | "entryLocalesByEntryId" | "translatableLocales">): DataNode[] {
  return nodes.map((node) => ({
    key: node.id,
    // rc-tree 5 derives aria-selected from selectability; expose the controlled selection instead.
    "aria-selected": node.id === selectedNodeId,
    title: <CmsNavigationRow node={node} resolvedPath={resolvedPaths.get(node.id) ?? null}
      entryStatus={node.entryId ? entryStatusById.get(node.entryId) ?? null : null}
      translatedLocales={getRowTranslatedLocales({ node, entryLocalesByEntryId })} translatableLocales={translatableLocales} />,
    children: buildTreeData({ nodes: node.children, selectedNodeId, resolvedPaths, entryStatusById, entryLocalesByEntryId, translatableLocales }),
  }));
}

interface CmsNavigationTreeProps {
  nodes: ReturnType<typeof buildEditableTree>;
  selectedNodeId: string | null;
  revealVersion: number;
  resolvedPaths: Map<string, string>;
  entryStatusById: Map<string, CmsCollectionListItem["status"]>;
  entryLocalesByEntryId: Record<string, string[]>;
  translatableLocales: Locale[];
  navigationLabel: string;
  isSaving: boolean;
  onSelect: (nodeId: string) => void;
  onMove: (args: { draggedId: string; targetId: string; position: DropPosition }) => void;
  onCanMove: (args: { draggedId: string; targetId: string }) => boolean;
}
