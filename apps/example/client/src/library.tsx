"use client";

import { listExampleArticlesAction } from "@xsaas/app/generated/browser/example.ts";
import { clientExampleMessages } from "@xsaas/app/generated/i18n/messages.ts";
import { useMessages } from "@xsaas/i18n/client.ts";
import { Button } from "@xsaas/ui/components/actions/button.tsx";
import { useHttpRead } from "@xsaas/saas-client/runtime/use-http-read.ts";
import { invalidateClientReads } from "@xsaas/saas-client/runtime/completion.ts";

/** @aiPurpose Read and refresh the actual published library through its generated HTTP operation.
 * @aiUsage Mount inside the example message provider in either the client or read-only publication preview. */
export function LibraryScreen() {
  const t = useMessages(clientExampleMessages);
  const state = useHttpRead({ key: "example-publications", workspaceId: null, read: ({ signal }) => listExampleArticlesAction({}, { signal }) });
  const articles = state.data;
  const refreshedAt = articles?.observedAt.toISOString();
  return <section className="space-y-4" aria-busy={state.isLoading}>
    <div className="flex items-center justify-between gap-4"><h1 className="text-2xl font-semibold">{t.library()}</h1><Button onClick={invalidateClientReads} disabled={state.isLoading}>{t.refresh()}</Button></div>
    {state.isLoading && <p role="status">{t.loading()}</p>}
    {state.error && <p role="alert">{t.unavailable()}</p>}
    {articles && <>
      <ul className="divide-y rounded-lg border">{articles.articles.map((article) => <li key={article.id} className="space-y-1 p-4"><a className="font-medium underline" href={article.pathname}>{article.title}</a><p>{article.description}</p></li>)}</ul>
      {articles.articles.length === 0 && <p>{t.empty()}</p>}
      <p className="text-sm text-muted-foreground">{t.updated()} <time dateTime={refreshedAt}>{refreshedAt}</time></p>
    </>}
  </section>;
}

