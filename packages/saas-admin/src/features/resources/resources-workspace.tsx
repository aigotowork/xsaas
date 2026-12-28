/** @aiPurpose Filter and explain the deployment resource directory using URL state and safe DTOs. */
"use client";
import { clientAdminResourcesMessages } from "@xsaas/app/generated/i18n/messages.ts";

import { Button, Empty, Input, Select, Tag } from "antd";
import { parseAsString, parseAsStringLiteral, useQueryStates } from "nuqs";

import { AdminHelpPopover } from "@xsaas/saas-admin/features/_components/console/admin-help-popover.tsx";
import { ExternalResourceLinks } from "@xsaas/saas-admin/features/_components/console/external-resource-links.tsx";
import { useMessages } from "@xsaas/i18n/client.ts";
import { Link } from "@xsaas/saas-client/runtime/navigation.tsx";
import type { ExternalResource, ResourceCategory, ResourceKind, ResourceProvider } from "@xsaas/saas-server/modules/external-resources/index.ts";

import { ResourcesFrame } from "./_layouts/resources-frame";

const PROVIDERS = ["cloudflare", "stripe", "google", "github"] as const satisfies readonly ResourceProvider[];
const CATEGORIES = ["infrastructure", "billing", "analytics", "identity", "deployment"] as const satisfies readonly ResourceCategory[];
const SEARCH_MAX_LENGTH = 200;
const CLOUDFLARE_INTEGRATION_KINDS = new Set<ResourceKind>(["emailSending", "emailRouting", "turnstile"]);
const FILTER_PARSERS = {
  q: parseAsString.withDefault(""),
  provider: parseAsStringLiteral(PROVIDERS),
  category: parseAsStringLiteral(CATEGORIES),
};

/** @aiPurpose Own searchable directory state and compose compact resource rows. @aiUsage Render safe resources under NuqsAdapter and the existing admin Ant Design provider. @aiBehavior Search, provider and category persist in the localized URL and survive refresh. */
export function ResourcesWorkspace({ resources }: ResourcesWorkspaceProps) {
  const t = useMessages(clientAdminResourcesMessages);
  const [filters, setFilters] = useQueryStates(FILTER_PARSERS, { history: "replace", shallow: true });
  const query = filters.q.trim().toLocaleLowerCase();
  const filtered = resources.filter((resource) => {
    if (filters.provider && resource.provider !== filters.provider) {
      return false;
    }
    if (filters.category && resource.category !== filters.category) {
      return false;
    }
    const searchText = [
      t.format(`kinds.${resource.kind}.name`), t.format(`kinds.${resource.kind}.purpose`),
      t.format(`providers.${resource.provider}`), t.format(`categories.${resource.category}`),
      resource.target.name, resource.target.accountId, resource.target.mode,
      ...resource.configurationKeys, ...resource.bindings,
      ...resource.actions.flatMap((action) => action.missingKeys),
    ].join(" ").toLocaleLowerCase();
    return searchText.includes(query);
  });
  const hasFilters = Boolean(filters.q || filters.provider || filters.category);
  const reset = () => { void setFilters({ q: "", provider: null, category: null }); };
  const header = <AdminHelpPopover title={t.sourceTitle()}>{t.sourceDescription()}</AdminHelpPopover>;
  const controls = (
    <div role="search" aria-label={t.filters.label()} className="resources-filters grid min-w-0 items-end gap-3">
      <div className="min-w-0 space-y-1">
        <label htmlFor="resource-search">{t.filters.search()}</label>
        <Input id="resource-search" maxLength={SEARCH_MAX_LENGTH} allowClear value={filters.q} placeholder={t.filters.placeholder()}
          onChange={(event) => { void setFilters({ q: event.target.value }); }} />
      </div>
      <div className="min-w-0 space-y-1">
        <label htmlFor="resource-provider">{t.filters.provider()}</label>
        <Select id="resource-provider" className="w-full" allowClear virtual={false} value={filters.provider} placeholder={t.filters.allProviders()}
          options={PROVIDERS.map((value) => ({ value, label: t.format(`providers.${value}`) }))}
          onChange={(value: ResourceProvider | undefined) => { void setFilters({ provider: value ?? null }); }} />
      </div>
      <div className="min-w-0 space-y-1">
        <label htmlFor="resource-category">{t.filters.category()}</label>
        <Select id="resource-category" className="w-full" allowClear virtual={false} value={filters.category} placeholder={t.filters.allCategories()}
          options={CATEGORIES.map((value) => ({ value, label: t.format(`categories.${value}`) }))}
          onChange={(value: ResourceCategory | undefined) => { void setFilters({ category: value ?? null }); }} />
      </div>
      <Button disabled={!hasFilters} onClick={reset}>{t.filters.reset()}</Button>
    </div>
  );

  return (
    <ResourcesFrame header={header} filters={controls}>
      <div aria-live="polite" aria-atomic="true" className="sr-only">
        {t.resultCount( { count: filtered.length })}
      </div>
      {filtered.length === 0 ? (
        <Empty description={t.empty()}>
          {hasFilters && <Button onClick={reset}>{t.filters.reset()}</Button>}
        </Empty>
      ) : (
        <div className="space-y-3" role="region" aria-label={t.directory()}>
          {filtered.map((resource) => <ResourceEntry key={resource.id} resource={resource} />)}
        </div>
      )}
    </ResourcesFrame>
  );
}

function ResourceEntry({ resource }: { resource: ExternalResource }) {
  const t = useMessages(clientAdminResourcesMessages);
  const configurationSection = resource.provider === "cloudflare" && !CLOUDFLARE_INTEGRATION_KINDS.has(resource.kind)
    ? "infrastructure" : "integrations";
  return (
    <article aria-label={t.format(`kinds.${resource.kind}.name`)} className="min-w-0 space-y-3 rounded-lg border border-border p-3 sm:p-4">
      <div className="flex flex-wrap gap-1">
        <Tag>{t.format(`providers.${resource.provider}`)}</Tag>
        <Tag>{t.format(`categories.${resource.category}`)}</Tag>
      </div>
      <ExternalResourceLinks resources={[resource]} variant="detailed" />
      <details className="min-w-0 text-sm">
        <summary className="cursor-pointer">{t.technicalDetails()}</summary>
        <dl className="resources-technical-details mt-3 grid min-w-0 gap-x-4 gap-y-2">
          <dt>{t.resourceId()}</dt><dd className="min-w-0 break-all font-mono">{resource.id}</dd>
          <dt>{t.bindings()}</dt><dd className="min-w-0 break-all font-mono">{resource.bindings.join(", ") || t.none()}</dd>
          <dt>{t.configurationKeys()}</dt><dd className="min-w-0 break-all font-mono">{resource.configurationKeys.join(", ") || t.none()}</dd>
        </dl>
        <Link href={`/admin/config?section=${configurationSection}`} className="mt-3 inline-block text-primary underline underline-offset-4">
          {t.openConfiguration()}
        </Link>
      </details>
    </article>
  );
}

interface ResourcesWorkspaceProps {
  resources: readonly ExternalResource[];
}
