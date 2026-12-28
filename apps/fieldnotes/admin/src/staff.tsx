import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { browserActionClient } from "@xsaas/app/generated/browser/client.ts";
import { clientFieldnotesMessages, clientErrorsMessages } from "@xsaas/app/generated/i18n/messages.ts";
import { useMessages } from "@xsaas/i18n/client.ts";
import { Button } from "@xsaas/ui/components/actions/button.tsx";

export async function loadScreen() {
  return <StaffUsers />;
}

function StaffUsers() {
  const t = useMessages(clientFieldnotesMessages);
  const errors = useMessages(clientErrorsMessages);
  const [page, setPage] = useState(1);
  const result = useQuery({ queryKey: ["fieldnotes-staff", page], queryFn: ({ signal }) => browserActionClient.listFieldnotesUsers({ page }, { signal }), retry: false });
  return <section className="space-y-4 p-6">
    <h1 className="text-2xl font-semibold">{t.admin()}</h1>
    {result.isPending && <p role="status">{t.loading()}</p>}
    {result.isError && <p role="alert">{errors.notAuthorized()}</p>}
    {result.data && <>
      <ul>{result.data.users.map((user) => <li key={user.id}>{user.email ?? user.id}</li>)}</ul>
      <Button disabled={page <= 1} onClick={() => setPage(page - 1)}>{t.previousPage()}</Button>
      <Button disabled={page >= result.data.totalPages} onClick={() => setPage(page + 1)}>{t.nextPage()}</Button>
    </>}
  </section>;
}
