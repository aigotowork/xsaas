import { Link } from "@xsaas/saas-vinext/i18n/navigation.ts";
import { apiOperationPathname } from "@xsaas/saas-server/runtime/operation/reference-paths.ts";
import type { getApiReferenceIndex } from "@xsaas/saas-server/runtime/operation/reference.ts";

import { ApiMethodBadge } from "./api-operation";
import { filterAttributes, GROUP_FILTER_ATTRIBUTES } from "./api-reference-dom";

// The directory contains summaries and real links; each destination renders one full operation.
export function ApiReferenceIndex({ view }: { view: Awaited<ReturnType<typeof getApiReferenceIndex>> }) {
  return (
    <div className="space-y-5">
      {view.groups.map((group) => (
        <section key={group.name} {...GROUP_FILTER_ATTRIBUTES} className="space-y-3">
          <h2 className="text-lg font-semibold tracking-tight">
            {group.name}
          </h2>

          <ul className="divide-y rounded-xl border bg-card/60">
            {group.operations.map((operation) => (
              <li
                key={operation.operationId}
                id={operation.anchorId}
                {...filterAttributes({
                  searchText: operation.searchText,
                  method: operation.method,
                })}
                className="scroll-mt-40"
              >
                <Link
                  href={apiOperationPathname(operation.operationId)}
                  prefetch={false}
                  className="grid gap-x-3 gap-y-1 px-4 py-3 transition-colors hover:bg-muted/50 focus-visible:outline-2 focus-visible:outline-ring sm:grid-cols-[4.5rem_minmax(0,1fr)]"
                >
                  <ApiMethodBadge method={operation.method} className="w-fit sm:row-span-2" />
                  <code className="min-w-0 break-all font-mono text-sm">{operation.path}</code>
                  <span className="min-w-0 text-sm text-muted-foreground">{operation.summary}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
