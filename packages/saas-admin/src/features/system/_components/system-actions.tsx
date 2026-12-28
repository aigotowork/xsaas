/** @aiPurpose Group existing maintenance actions by affected object and retain their actual outcomes. */
"use client";
import { clientAdminOperationsSystemMessages } from "@xsaas/app/generated/i18n/messages.ts";

import { Alert, App, Button, Card, Modal, Typography } from "antd";
import { CloudServiceIcon as Cloud, DatabaseIcon as Database, CodeFileIcon as FileCode, LanguageIcon as Globe } from "@xsaas/ui/assets/families/icons/subjects.ts";
import { RefreshIcon as RefreshCw, SearchIcon as Search, DeleteIcon as Trash2 } from "@xsaas/ui/assets/families/icons/actions.ts";
import { useAction } from "@xsaas/saas-client/runtime/action.ts";
import { useState } from "react";
import { useMessages } from "@xsaas/i18n/client.ts";
import { runSystemAction } from "@xsaas/app/generated/browser/administration.ts";
import { EDGE_HTML_CACHE_TTL_MINUTES } from "@xsaas/saas-server/runtime/policy/cache/cache-control.ts";
import { MARKDOWN_PAGE_CACHE_PREFIX, VINEXT_CACHE_PREFIX } from "@xsaas/saas-server/runtime/policy/cache/kv-prefixes.ts";
import type { AdminSystemActionAvailability } from "@xsaas/saas-server/modules/administration/system-actions/index.ts";

type ActionKey =
  | "rebuild-all"
  | "clear-search-cache-all"
  | "clear-cms-cache"
  | "purge-vinext-kv-cache"
  | "purge-workers-cdn-cache"
  | "purge-edge-html-cache"
  | "purge-cloudflare-cdn-cache";

type SystemActionInput = NonNullable<Parameters<typeof runSystemAction>[0]>;

interface PendingConfirm {
  key: ActionKey;
  input: SystemActionInput;
  title: string;
  description: string;
  destructive?: boolean;
}

const GLOBAL_ACTIONS = [
  {
    key: "rebuild-all" as ActionKey,
    group: "search",
    icon: Search,
    title: "Actions.rebuildAll.title",
    description: "Actions.rebuildAll.description",
    variant: "outline" as const,
    confirm: {
      input: { type: "rebuild-search-index" } satisfies SystemActionInput,
      title: "Actions.rebuildAll.confirmTitle",
      description: "Actions.rebuildAll.confirmDescription",
    },
  },
  {
    key: "clear-search-cache-all" as ActionKey,
    group: "search",
    icon: RefreshCw,
    title: "Actions.clearSearch.title",
    description: "Actions.clearSearch.description",
    variant: "outline" as const,
    confirm: {
      input: { type: "clear-search-cache" } satisfies SystemActionInput,
      title: "Actions.clearSearch.confirmTitle",
      description: "Actions.clearSearch.confirmDescription",
    },
  },
  {
    key: "clear-cms-cache" as ActionKey,
    group: "data",
    icon: Database,
    title: "Actions.clearCms.title",
    description: "Actions.clearCms.description",
    variant: "outline" as const,
    confirm: {
      input: { type: "clear-cms-cache" } satisfies SystemActionInput,
      title: "Actions.clearCms.confirmTitle",
      description: "Actions.clearCms.confirmDescription",
    },
  },
  {
    key: "purge-vinext-kv-cache" as ActionKey,
    group: "data",
    icon: Trash2,
    title: "Actions.purgeVinext.title",
    description: "Actions.purgeVinext.description",
    variant: "destructive" as const,
    confirm: {
      input: { type: "purge-vinext-kv-cache" } satisfies SystemActionInput,
      title: "Actions.purgeVinext.confirmTitle",
      description: "Actions.purgeVinext.confirmDescription",
      destructive: true,
    },
  },
  {
    key: "purge-workers-cdn-cache" as ActionKey,
    group: "edge",
    icon: Globe,
    title: "Actions.purgeWorkers.title",
    description: "Actions.purgeWorkers.description",
    variant: "destructive" as const,
    confirm: {
      input: { type: "purge-workers-cdn-cache" } satisfies SystemActionInput,
      title: "Actions.purgeWorkers.confirmTitle",
      description: "Actions.purgeWorkers.confirmDescription",
      destructive: true,
    },
  },
  {
    key: "purge-edge-html-cache" as ActionKey,
    group: "edge",
    icon: FileCode,
    title: "Actions.purgeHtml.title",
    description: "Actions.purgeHtml.description",
    variant: "destructive" as const,
    confirm: {
      input: { type: "purge-edge-html-cache" } satisfies SystemActionInput,
      title: "Actions.purgeHtml.confirmTitle",
      description: "Actions.purgeHtml.confirmDescription",
      destructive: true,
    },
  },
  {
    key: "purge-cloudflare-cdn-cache" as ActionKey,
    group: "edge",
    icon: Cloud,
    // The zone purge requires credentials; unavailable deployments keep the setup warning instead.
    availabilityKey: "purgeCloudflareCdnCache" as const,
    title: "Actions.purgeCloudflare.title",
    description: "Actions.purgeCloudflare.description",
    variant: "destructive" as const,
    confirm: {
      input: { type: "purge-cloudflare-cdn-cache" } satisfies SystemActionInput,
      title: "Actions.purgeCloudflare.confirmTitle",
      description: "Actions.purgeCloudflare.confirmDescription",
      destructive: true,
    },
  },
] as const;

type GlobalAction = (typeof GLOBAL_ACTIONS)[number];

const ACTION_GROUPS = ["search", "data", "edge"] as const;

/** @aiPurpose Execute only the established maintenance actions with explicit consequences. @aiUsage Pass server-computed availability; partial results remain warnings in the page. */
export function SystemActions({ availability }: { availability: AdminSystemActionAvailability }) {
  const t = useMessages(clientAdminOperationsSystemMessages);
  const { message } = App.useApp();
  const [activeAction, setActiveAction] = useState<ActionKey | null>(null);
  const [pendingConfirm, setPendingConfirm] = useState<PendingConfirm | null>(null);
  const [lastResult, setLastResult] = useState<{ type: "success" | "warning" | "error"; message: string } | null>(null);
  const { execute } = useAction(runSystemAction, {
    onSuccess: ({ data }) => {
      const result = { type: data?.partial ? "warning" as const : "success" as const, message: data?.message ?? t.completed() };
      setLastResult(result);
      void message.open({ type: result.type, content: result.message });
      setActiveAction(null);
      setPendingConfirm(null);
    },
    onError: ({ error }) => {
      const failure = error.serverError?.message || t.failed();
      setLastResult({ type: "error", message: failure });
      void message.error(failure);
      setActiveAction(null);
    },
  });
  function confirmPending() {
    if (!pendingConfirm || activeAction !== null) {
      return;
    }
    setLastResult(null);
    setActiveAction(pendingConfirm.key);
    execute(pendingConfirm.input);
  }
  const isAnyExecuting = activeAction !== null;
  return <div className="flex flex-col gap-4">
    <Typography.Paragraph>{t.actionsDescription()}</Typography.Paragraph>
    {ACTION_GROUPS.map((group) => <Card key={group} styles={{ title: { whiteSpace: "normal" } }} title={t.format(`Groups.${group}.title`)}>
      <Typography.Paragraph>{t.format(`Groups.${group}.description`)}</Typography.Paragraph>
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {GLOBAL_ACTIONS.filter((action) => action.group === group && isActionAvailable({ action, availability })).map(({ key, icon: Icon, title, description, variant, confirm }) => <Card key={key} size="small" styles={{ title: { whiteSpace: "normal" } }} title={t.format(title)} className="h-full">
          <div className="flex h-full flex-col gap-3">
            <Typography.Paragraph>{t.format(description, { minutes: EDGE_HTML_CACHE_TTL_MINUTES })}</Typography.Paragraph>
            <Button danger={variant === "destructive"} disabled={isAnyExecuting} loading={activeAction === key} icon={<Icon className="size-4" />} onClick={() => setPendingConfirm({
              key, input: confirm.input, title: t.format(confirm.title),
              description: t.format(confirm.description, { minutes: EDGE_HTML_CACHE_TTL_MINUTES, vinextPrefix: VINEXT_CACHE_PREFIX, markdownPrefix: MARKDOWN_PAGE_CACHE_PREFIX }),
              destructive: "destructive" in confirm && confirm.destructive,
            })}>{activeAction === key ? t.running() : t.run()}</Button>
          </div>
        </Card>)}
      </div>
    </Card>)}
    {lastResult ? <Alert type={lastResult.type} showIcon message={t.lastResult()} description={lastResult.message} role="status" /> : null}
    <Modal open={pendingConfirm !== null} title={pendingConfirm?.title} okText={t.format(isAnyExecuting ? "running" : "confirm")} cancelText={t.cancel()} confirmLoading={isAnyExecuting}
      okButtonProps={{ danger: pendingConfirm?.destructive }} cancelButtonProps={{ disabled: isAnyExecuting }} closable={!isAnyExecuting} maskClosable={!isAnyExecuting} keyboard={!isAnyExecuting}
      onCancel={() => setPendingConfirm(null)} onOk={confirmPending}>
      <Typography.Paragraph>{pendingConfirm?.description}</Typography.Paragraph>
      {lastResult?.type === "error" ? <Alert type="error" showIcon message={lastResult.message} /> : null}
    </Modal>
  </div>;
}

function isActionAvailable({ action, availability }: { action: GlobalAction; availability: AdminSystemActionAvailability }): boolean {
  return "availabilityKey" in action ? availability[action.availabilityKey] : true;
}
