/** @aiPurpose Render new and existing CMS editors from explicit client route data. */
"use client";
import { clientAdminCmsLabelsMessages, clientAdminCmsMessages } from "@xsaas/app/generated/i18n/messages.ts";

import { useEffect } from "react";
import { useLoaderData, useOutletContext, useSearchParams } from "react-router";
import { cmsConfig, type CollectionsUnion } from "@xsaas/app/config/cms-collections.ts";
import { useMessages } from "@xsaas/i18n/client.ts";
import { localizedCmsLabel } from "@xsaas/saas-server/modules/cms/configuration/localized-label.ts";
import { CmsEntryForm } from "../_components/cms-entry-form";
import { CmsEntryLocaleSwitcher } from "../_components/cms-entry-locale-switcher";
import { cmsEditorReturnTo } from "../_components/navigation/cms-editor-navigation";
import type { loadEditorContext } from "./workspace";

/** @aiPurpose Create an entry inside the selected collection without a document reload. @aiUsage Render the new route without a server page request; saving replaces it with the saved entry route. */
export function CmsNewEntryScreen() {
  return <EntryEditor mode="create" />;
}

/** @aiPurpose Seed an editor from its admitted loader snapshot and reset on entry identity changes. @aiUsage Seed the editor from its loader; changing entry identity resets its form while explicit refresh can retain edits. */
export function CmsEditEntryScreen() {
  const data = useLoaderData<typeof loadEditorContext>();
  return <EntryEditor key={data.entry.id} mode="edit" data={data} />;
}

function EntryEditor({ mode, data }: EntryEditorProps) {
  const { collection } = useOutletContext<{ collection: CollectionsUnion }>();
  const [query] = useSearchParams();
  const returnTo = cmsEditorReturnTo({ collection, value: query.get("returnTo") ?? undefined });
  const t = useMessages(clientAdminCmsMessages);
  const labels = useMessages(clientAdminCmsLabelsMessages);
  const singular = localizedCmsLabel({ label: cmsConfig.collections[collection].labels.singular, translate: labels.format });
  const title = t.format(mode === "create" ? "createItem" : "editItem", { name: singular });
  const entry = data?.entry;
  const sibling = data?.siblings.find((item) => item.locale === entry?.locale);
  useEffect(() => { document.title = t.adminTitle( { title }); }, [t.format, title]);

  return <CmsEntryForm collection={collection} mode={mode} entry={entry} returnTo={returnTo}
    pageTitle={title} pageSubtitle={entry?.title ?? t.newItemDescription( { name: singular.toLowerCase() })}
    navigationPublicUrl={data?.navigationPublicUrl}
    staleFields={sibling?.isStale ? sibling.staleFields : undefined}
    context={entry && data ? (acceptLeave) => <CmsEntryLocaleSwitcher collection={collection} slug={entry.slug}
      currentLocale={entry.locale} siblings={data.siblings} returnTo={returnTo} onBeforeNavigate={acceptLeave} /> : undefined} />;
}

interface EntryEditorProps {
  mode: "create" | "edit";
  data?: Awaited<ReturnType<typeof loadEditorContext>>;
}
