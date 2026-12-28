/** @aiPurpose Compare and restore CMS entry versions with Ant Design confirmation and retained failure feedback. */
"use client";
import { clientAdminCmsMessages } from "@xsaas/app/generated/i18n/messages.ts";

import { useLocale, useMessages } from "@xsaas/i18n/client.ts";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Alert, App, Button, Card, Drawer, Empty, Skeleton, Space, Tag, Typography, theme } from "antd";
import type { Change } from "diff";
import { diffLines } from "diff/lib/diff/line.js";
import { diffWordsWithSpace } from "diff/lib/diff/word.js";
import type { JSONContent } from "@tiptap/core";
import type { CmsEntryVersion, GetCmsCollectionResult } from "@xsaas/saas-server/modules/cms/model/index.ts";
import { useAction } from "@xsaas/saas-client/runtime/action.ts";
import { revertCmsEntryVersionAction, getCmsEntryVersionsAction, deleteCmsEntryVersionAction } from "@xsaas/app/generated/browser/cms.ts";
import { formatRelativeDateTime } from "@xsaas/saas-server/runtime/utils/formatting/format-date.ts";

import { useWarnAfterCmsWrite } from "../../_components/zone-purge-warning";
import { getCmsStatusLabel } from "../../_components/cms-entry-status-badge";
import { CmsVersionHistoryLayout } from "./layouts/cms-version-history-layout";
import { contentToMarkdown } from "./version-history-markdown";

/** @aiPurpose Compare and restore saved CMS versions. @aiUsage Keep entry context and restoration callbacks with the owning editor. */
export function VersionHistory({ entryId, currentVersion, isOpen, onOpenChange, onVersionCountChange, onRestored }: VersionHistoryProps) {
  const t = useMessages(clientAdminCmsMessages);
  const { token } = theme.useToken();
  const { message, modal } = App.useApp();
  const warnAfterCmsWrite = useWarnAfterCmsWrite();
  const [selectedVersion, setSelectedVersion] = useState<CmsEntryVersion | null>(null);
  const [error, setError] = useState<string | null>(null);

  const { fetchVersions, versions, isLoadingVersions } = useVersionHistoryRead({ entryId, isOpen, onVersionCountChange, onError: setError });

  const { executeAsync: revertVersion, isExecuting: isReverting } = useAction(revertCmsEntryVersionAction, {
    onSuccess: ({ data }) => {
      warnAfterCmsWrite(data);
      void message.success(data?.scheduleCleared ? t.scheduleCleared() : t.entryReverted());
      onOpenChange(false);
      onRestored?.();
    },
    onError: () => {
      setError(t.entryRevertError());
      void message.error(t.entryRevertError());
    },
  });
  const { executeAsync: deleteVersion, isExecuting: isDeleting } = useAction(deleteCmsEntryVersionAction, {
    onSuccess: () => {
      void message.success(t.versionDeleted());
      setSelectedVersion(null);
      fetchVersions({ entryId });
    },
    onError: () => {
      setError(t.versionDeleteError());
      void message.error(t.versionDeleteError());
    },
  });
  const busy = isDeleting || isReverting;
  const isLatestVersion = versions?.[0]?.id === selectedVersion?.id;
  const canDelete = Boolean(selectedVersion && versions && versions.length > 1 && !isLatestVersion);
  const contentDiff = useMemo(() => selectedVersion && currentVersion ? createContentDiff({
    emptyLabel: t.emptyContent(), currentContent: currentVersion.content, selectedContent: selectedVersion.content,
  }) : null, [currentVersion, selectedVersion, t.format]);

  function handleRestore() {
    if (!selectedVersion || isLatestVersion) {
      return;
    }
    const version = selectedVersion;
    modal.confirm({ title: t.restoreVersionTitle(), content: t.restoreVersionDescription(), okText: t.restore(), cancelText: t.cancel(),
      onOk: async () => {
        setError(null);
        const result = await revertVersion({ entryId, versionId: version.id });
        if (!result?.data) {
          throw new Error(t.entryRevertError());
        }
      },
    });
  }

  function handleDelete() {
    if (!selectedVersion || !canDelete) {
      return;
    }
    const version = selectedVersion;
    modal.confirm({ title: t.confirmTitle(), content: t.deleteVersionDescription(), okText: t.delete(), cancelText: t.cancel(), okButtonProps: { danger: true },
      onOk: async () => {
        setError(null);
        const result = await deleteVersion({ entryId, versionId: version.id });
        if (!result?.data) {
          throw new Error(t.versionDeleteError());
        }
      },
    });
  }

  return (
    <Drawer open={isOpen} onClose={() => onOpenChange(false)} title={t.versionHistory()} width={1500} styles={{ wrapper: { maxWidth: "100vw" } }} closable={!busy} maskClosable={!busy} keyboard={!busy}>
      <style>{`
        .cms-version-content-diff {
          display: block;
          overflow: hidden;
          border: 1px solid ${token.colorBorder};
          border-radius: 0.375rem;
          background: ${token.colorBgContainer};
          font-size: 0.8125rem;
          line-height: 1.6;
        }

        .cms-version-field-diff {
          display: block;
          max-width: 100%;
          overflow: hidden;
          border: 1px solid ${token.colorBorder};
          border-radius: 0.375rem;
          background: ${token.colorBgContainer};
          font-size: 0.8125rem;
          font-weight: 400;
          line-height: 1.45;
          vertical-align: top;
        }

        .cms-version-diff-lines {
          font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace;
        }

        .cms-version-diff-line {
          display: grid;
          grid-template-columns: 2rem minmax(0, 1fr);
          min-height: 1.6em;
        }

        .cms-version-diff-line-context {
          color: ${token.colorTextSecondary};
        }

        .cms-version-diff-line-added {
          background: ${token.colorSuccessBg};
          color: ${token.colorSuccessText};
        }

        .cms-version-diff-line-removed {
          background: ${token.colorErrorBg};
          color: ${token.colorErrorText};
        }

        .cms-version-diff-marker {
          user-select: none;
          padding-inline: 0.75rem;
          text-align: center;
          color: currentColor;
          opacity: 0.72;
        }

        .cms-version-diff-code {
          min-width: 0;
          padding-right: 0.75rem;
          white-space: pre-wrap;
          overflow-wrap: anywhere;
        }

        .cms-version-diff-word {
          border-radius: 0.1875rem;
          background: ${token.colorSuccessBgHover};
          box-decoration-break: clone;
          -webkit-box-decoration-break: clone;
        }

        .cms-version-diff-line-removed .cms-version-diff-word {
          background: ${token.colorErrorBgHover};
          text-decoration: line-through;
        }
      `}</style>

      <Typography.Paragraph type="secondary">{t.versionHistoryHelp()}</Typography.Paragraph>
      {error && <Alert type="error" showIcon message={error} action={<Button size="small" disabled={busy} onClick={() => fetchVersions({ entryId })}>{t.retry()}</Button>} />}
      <CmsVersionHistoryLayout versions={<VersionHistoryList versions={versions} selectedVersionId={selectedVersion?.id}
        loading={isLoadingVersions} busy={busy} onSelect={setSelectedVersion} />}>
        {selectedVersion ? <SelectedVersionComparison selectedVersion={selectedVersion} currentVersion={currentVersion}
          contentDiff={contentDiff} actions={<VersionHistoryActions canDelete={canDelete} isLatestVersion={isLatestVersion}
            busy={busy} isDeleting={isDeleting} isReverting={isReverting} onDelete={handleDelete} onRestore={handleRestore} />} />
          : <Empty description={<><p>{t.selectVersion()}</p><p>{t.selectVersionHelp()}</p></>} />}
      </CmsVersionHistoryLayout>
    </Drawer>
  );
}

function VersionHistoryList({ versions, selectedVersionId, loading, busy, onSelect }: VersionHistoryListProps) {
  const t = useMessages(clientAdminCmsMessages);
  const locale = useLocale();
  return <div className="flex min-w-0 flex-col gap-3">
    {loading && <Skeleton active paragraph={{ rows: 4 }} />}
    {!loading && versions?.length === 0 && <Empty description={t.versionsEmpty()} image={Empty.PRESENTED_IMAGE_SIMPLE} />}
    {versions?.map((version, index) => <Button key={version.id} type={selectedVersionId === version.id ? "primary" : "default"} disabled={busy} onClick={() => onSelect(version)} style={{ height: "auto", whiteSpace: "normal", textAlign: "start", padding: 12 }}>
      <span className="flex min-w-0 flex-col gap-1">
        <span>{t.versionNumber( { number: version.versionNumber })} {index === 0 && <Tag>{t.latest()}</Tag>}</span>
        <span>{formatRelativeDateTime(version.createdAt, locale)}</span>
      </span>
    </Button>)}
  </div>;
}

function SelectedVersionComparison({ selectedVersion, currentVersion, contentDiff, actions }: SelectedVersionComparisonProps) {
  const t = useMessages(clientAdminCmsMessages);
  const locale = useLocale();
  return <>
    <div className="flex min-w-0 flex-wrap items-start justify-between gap-3">
      <div>
        <Typography.Title level={4}>{t.comparingVersion( { number: selectedVersion.versionNumber, time: formatRelativeDateTime(selectedVersion.createdAt, locale) })}</Typography.Title>
        <Typography.Paragraph type="secondary">{t.restoreChanges( { time: currentVersion ? ` (${formatRelativeDateTime(currentVersion.updatedAt, locale)})` : "" })}</Typography.Paragraph>
      </div>
      {actions}
    </div>
    <Card title={t.title()}><ValueDiff currentValue={currentVersion?.title} selectedValue={selectedVersion.title} /></Card>
    <Card title={t.content()}>
      {contentDiff?.hasChanges ? <DiffViewer className="cms-version-content-diff" diff={contentDiff} /> : <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={contentDiff ? t.noContentChanges() : t.currentUnavailable()} />}
    </Card>
    <Card title={t.metadata()}>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <FieldDiff currentValue={currentVersion?.slug} label={t.slug()} selectedValue={selectedVersion.slug} />
        <FieldDiff currentValue={currentVersion ? getCmsStatusLabel({ status: currentVersion.status, translate: t.format }) : undefined} label={t.status()} selectedValue={getCmsStatusLabel({ status: selectedVersion.status, translate: t.format })} />
      </div>
    </Card>
  </>;
}

function VersionHistoryActions({ canDelete, isLatestVersion, busy, isDeleting, isReverting, onDelete, onRestore }: VersionHistoryActionsProps) {
  const t = useMessages(clientAdminCmsMessages);
  return <Space wrap>
    {canDelete && <Button danger onClick={onDelete} loading={isDeleting} disabled={busy}>{t.deleteVersion()}</Button>}
    <Button onClick={onRestore} disabled={busy || isLatestVersion} loading={isReverting}>{isLatestVersion ? t.currentVersion() : t.restoreVersion()}</Button>
  </Space>;
}

function useVersionHistoryRead({ entryId, isOpen, onVersionCountChange, onError }: VersionHistoryReadOptions) {
  const t = useMessages(clientAdminCmsMessages);
  const { message } = App.useApp();
  const { execute: fetchVersions, result: versionsResult, isExecuting: isLoadingVersions } = useAction(getCmsEntryVersionsAction, {
    onExecute: () => onError(null),
    onError: () => {
      onError(t.versionsLoadError());
      void message.error(t.versionsLoadError());
    },
  });
  useEffect(() => {
    if (isOpen) {
      fetchVersions({ entryId });
    }
  }, [isOpen, entryId, fetchVersions]);
  const versions = versionsResult.data;
  useEffect(() => {
    if (versions) {
      onVersionCountChange?.(versions.length);
    }
  }, [onVersionCountChange, versions]);
  return { fetchVersions, versions, isLoadingVersions };
}

interface VersionHistoryReadOptions {
  entryId: string;
  isOpen: boolean;
  onVersionCountChange?: (count: number) => void;
  onError: (description: string | null) => void;
}

interface VersionHistoryListProps {
  versions: CmsEntryVersion[] | undefined;
  selectedVersionId: string | undefined;
  loading: boolean;
  busy: boolean;
  onSelect: (version: CmsEntryVersion) => void;
}

interface SelectedVersionComparisonProps {
  selectedVersion: CmsEntryVersion;
  currentVersion: GetCmsCollectionResult | null;
  contentDiff: LocalDiff | null;
  actions: ReactNode;
}

interface VersionHistoryActionsProps {
  canDelete: boolean;
  isLatestVersion: boolean;
  busy: boolean;
  isDeleting: boolean;
  isReverting: boolean;
  onDelete: () => void;
  onRestore: () => void;
}

interface DiffSegment {
  type: "changed" | "unchanged";
  value: string;
}

interface DiffLine {
  id: string;
  segments: DiffSegment[];
  type: "added" | "context" | "removed";
}

interface LocalDiff {
  hasChanges: boolean;
  lines: DiffLine[];
}

function createContentDiff({
  currentContent,
  selectedContent,
  emptyLabel,
}: {
  currentContent: JSONContent;
  selectedContent: JSONContent;
  emptyLabel: string;
}) {
  return createUnifiedDiff({
    currentValue: contentToMarkdown(currentContent) || emptyLabel,
    selectedValue: contentToMarkdown(selectedContent) || emptyLabel,
  });
}

function createTextDiff({
  currentValue,
  selectedValue,
}: {
  currentValue: string;
  selectedValue: string;
}) {
  return createUnifiedDiff({
    currentValue,
    selectedValue,
  });
}

function createUnifiedDiff({
  currentValue,
  selectedValue,
}: {
  currentValue: string;
  selectedValue: string;
}): LocalDiff {
  const changes = diffLines(currentValue, selectedValue);
  const lines: DiffLine[] = [];

  for (let index = 0; index < changes.length; index += 1) {
    const change = changes[index];
    const nextChange = changes[index + 1];

    if (change.removed && nextChange?.added) {
      lines.push(...createChangedLinePair({
        addedValue: nextChange.value,
        removedValue: change.value,
        startIndex: lines.length,
      }));
      index += 1;
      continue;
    }

    lines.push(...createDiffLinesFromChange({
      change,
      startIndex: lines.length,
    }));
  }

  return {
    hasChanges: changes.some((change) => change.added || change.removed),
    lines,
  };
}

function createChangedLinePair({
  addedValue,
  removedValue,
  startIndex,
}: {
  addedValue: string;
  removedValue: string;
  startIndex: number;
}): DiffLine[] {
  const addedLines = splitDiffLines(addedValue);
  const removedLines = splitDiffLines(removedValue);
  const lineCount = Math.max(addedLines.length, removedLines.length);
  const lines: DiffLine[] = [];

  for (let index = 0; index < lineCount; index += 1) {
    const addedLine = addedLines[index];
    const removedLine = removedLines[index];

    if (removedLine !== undefined && addedLine !== undefined) {
      const wordDiff = diffWordsWithSpace(removedLine, addedLine);
      lines.push({
        id: `${startIndex + lines.length}-removed`,
        segments: createWordSegments({ changeType: "removed", wordDiff }),
        type: "removed",
      });
      lines.push({
        id: `${startIndex + lines.length}-added`,
        segments: createWordSegments({ changeType: "added", wordDiff }),
        type: "added",
      });
      continue;
    }

    if (removedLine !== undefined) {
      lines.push(createDiffLine({
        id: `${startIndex + lines.length}-removed`,
        type: "removed",
        value: removedLine,
      }));
    }

    if (addedLine !== undefined) {
      lines.push(createDiffLine({
        id: `${startIndex + lines.length}-added`,
        type: "added",
        value: addedLine,
      }));
    }
  }

  return lines;
}

function createDiffLinesFromChange({
  change,
  startIndex,
}: {
  change: Change;
  startIndex: number;
}): DiffLine[] {
  const type = change.added ? "added" : change.removed ? "removed" : "context";

  return splitDiffLines(change.value).map((value, index) =>
    createDiffLine({
      id: `${startIndex + index}-${type}`,
      type,
      value,
    })
  );
}

function createDiffLine({
  id,
  type,
  value,
}: {
  id: string;
  type: DiffLine["type"];
  value: string;
}): DiffLine {
  return {
    id,
    segments: [{ type: type === "context" ? "unchanged" : "changed", value }],
    type,
  };
}

function createWordSegments({
  changeType,
  wordDiff,
}: {
  changeType: "added" | "removed";
  wordDiff: Change[];
}): DiffSegment[] {
  return wordDiff
    .filter((part) => changeType === "added" ? !part.removed : !part.added)
    .map((part) => ({
      type: part.added || part.removed ? "changed" : "unchanged",
      value: part.value,
    }));
}

function splitDiffLines(value: string): string[] {
  const lines = value.split("\n");

  if (lines.at(-1) === "") {
    lines.pop();
  }

  return lines.length > 0 ? lines : [""];
}

function DiffViewer({
  className,
  diff,
}: {
  className: string;
  diff: LocalDiff;
}) {
  return (
    <div className={className}>
      <div className="cms-version-diff-lines">
        {diff.lines.map((line) => (
          <div
            className={`cms-version-diff-line cms-version-diff-line-${line.type}`}
            key={line.id}
          >
            <span className="cms-version-diff-marker">
              {line.type === "added" ? "+" : line.type === "removed" ? "-" : " "}
            </span>
            <span className="cms-version-diff-code">
              {line.segments.map((segment, index) => (
                <span
                  className={segment.type === "changed" ? "cms-version-diff-word" : undefined}
                  key={`${line.id}-${index}`}
                >
                  {segment.value || " "}
                </span>
              ))}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

function FieldDiff({
  currentValue,
  label,
  selectedValue,
}: {
  currentValue: string | null | undefined;
  label: string;
  selectedValue: string | null | undefined;
}) {
  return (
    <div>
      <Typography.Text type="secondary">{label}</Typography.Text><br />
      <ValueDiff currentValue={currentValue} selectedValue={selectedValue} />
    </div>
  );
}

function ValueDiff({
  currentValue,
  selectedValue,
}: {
  currentValue: string | null | undefined;
  selectedValue: string | null | undefined;
}) {
  const t = useMessages(clientAdminCmsMessages);
  const current = currentValue || t.none();
  const selected = selectedValue || t.none();
  const diff = createTextDiff({
    currentValue: current,
    selectedValue: selected,
  });

  return diff.hasChanges ? (
    <DiffViewer
      className="cms-version-field-diff"
      diff={diff}
    />
  ) : (
    <span>{current}</span>
  );
}

interface VersionHistoryProps {
  entryId: string;
  currentVersion: GetCmsCollectionResult | null;
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  onVersionCountChange?: (count: number) => void;
  onRestored?: () => void;
}
