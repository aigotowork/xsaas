"use client";

import { useState } from "react";
import { Link } from "react-router";
import type { AdminScreenInput } from "@xsaas/saas-admin/composition/contracts.ts";
import { clientExampleMessages } from "@xsaas/app/generated/i18n/messages.ts";
import { useMessages } from "@xsaas/i18n/client.ts";
import { useHttpRead } from "@xsaas/saas-client/runtime/use-http-read.ts";
import { invalidateClientReads } from "@xsaas/saas-client/runtime/completion.ts";
import { Button } from "@xsaas/ui/components/actions/button.tsx";
import { readStaffLibraryEntries } from "../../client/src/library-operations.ts";
import { LibraryEntryEditor } from "../../client/src/workspace-library-editor.tsx";
import { LibraryEntrySnapshot } from "../../client/src/library-entry-content.tsx";
import { ID_MAX_LENGTH } from "@xsaas/saas-server/contracts/policy.ts";
import { useLibraryLocation } from "../../client/src/use-library-location.ts";

export async function loadScreen({ signal }: AdminScreenInput) {
  signal.throwIfAborted();
  return <StaffLibraryScreen />;
}

function StaffLibraryScreen() {
  const t = useMessages(clientExampleMessages);
  const { location, navigate } = useLibraryLocation();
  const workspaceId = location.workspace;
  const entryId = location.entry;
  const [target, setTarget] = useState(workspaceId ?? "");
  return <main className="container mx-auto max-w-4xl space-y-6 p-6">
    <h1 className="text-2xl font-semibold">{t.staffLibrary()}</h1>
    <form method="post" className="flex flex-wrap items-end gap-3" onSubmit={(event) => {
      event.preventDefault();
      void navigate({ workspace: target.trim() });
    }}>
      <label className="grid gap-1">{t.workspaceId()}<input className="rounded border bg-background p-2" value={target} onChange={(event) => setTarget(event.target.value)} required maxLength={ID_MAX_LENGTH} /></label><Button type="submit">{t.openWorkspace()}</Button>
    </form>
    {workspaceId && (entryId ? <LibraryEntryEditor workspaceId={workspaceId} entryId={entryId} audience="staff" /> : <StaffEntries workspaceId={workspaceId} />)}
  </main>;
}

function StaffEntries({ workspaceId }: { workspaceId: string }) {
  const t = useMessages(clientExampleMessages);
  const { location, navigate } = useLibraryLocation();
  const cursor = location.cursor ?? undefined;
  const state = useHttpRead({ key: JSON.stringify(["staff-example-library", cursor]), workspaceId, read: ({ signal }) => readStaffLibraryEntries({ workspaceId, cursor }, { signal }) });
  if (state.isLoading) {
    return <p role="status">{t.loadingEntries()}</p>;
  }
  if (state.error || !state.data) {
    return <div role="alert"><p>{state.error || t.failed()}</p><Button onClick={invalidateClientReads}>{t.refresh()}</Button></div>;
  }
  return <section className="space-y-4"><Button variant="outline" onClick={invalidateClientReads}>{t.refresh()}</Button>
    {state.data.items.length === 0 && <p>{t.entriesEmpty()}</p>}
    <ul className="divide-y rounded border">{state.data.items.map((entry) => <li key={entry.id} className="space-y-2 p-4"><LibraryEntrySnapshot entry={entry} /><Link data-client-workspace-link="true" className="underline" to={`?${new URLSearchParams({ workspace: workspaceId, entry: entry.id })}`}>{t.edit()}</Link></li>)}</ul>
    <div className="flex gap-3">{cursor && <Button variant="outline" onClick={() => { void navigate({ workspace: workspaceId }); }}>{t.firstPage()}</Button>}{state.data.nextCursor && <Button variant="outline" onClick={() => {
      if (state.data?.nextCursor) {
        void navigate({ workspace: workspaceId, cursor: state.data.nextCursor });
      }
    }}>{t.nextPage()}</Button>}</div>
  </section>;
}
