/** @aiPurpose Describe granted scopes in catalog order while retaining unknown historical grants. */
"use client";
import { clientApiScopesMessages } from "@xsaas/app/generated/i18n/messages.ts";


import { useMessages } from "@xsaas/i18n/client.ts";

import { API_SCOPES, apiScopeAction, apiScopeResource, compareByCatalogOrder, isApiScope } from "@xsaas/saas-server/runtime/operation/scopes.ts";
import { cn } from "@xsaas/ui/lib/utils.ts";

// One rendering of "what this credential may do", shared by the API key list and the connected-apps
// list so a scope reads the same wherever it is granted. Bare pills say nothing to anyone who has
// not memorised the catalog, so every scope carries its description.

// Scopes read `resource:action`; brightening the action is what a user scans for when deciding
// whether a grant is safe. A name with no action (no separator) renders whole.
function ScopeToken({ scope }: { scope: string }) {
  const action = apiScopeAction(scope);
  const hasAction = action !== scope;

  return (
    <span className="font-mono text-xs leading-none text-muted-foreground">
      {hasAction ? `${apiScopeResource(scope)}:` : scope}
      {hasAction ? <span className="font-medium text-foreground">{action}</span> : null}
    </span>
  );
}

/** @aiPurpose Pair each retained scope token with its public or caller-supplied description.
 * @aiUsage Pass granted scope names; descriptions can explain scopes outside the public catalog.
 */
export function ApiScopeGrid({
  scopes,
  className,
  descriptions,
}: {
  scopes: string[];
  className?: string;
  /**
   * Copy for scopes outside the public catalog, supplied by the caller. The internal catalog is
   * `server-only`, so an admin surface resolves its descriptions on the server and passes them in
   * rather than this component reaching for them.
   */
  descriptions?: Record<string, string>;
}) {
  const tScopes = useMessages(clientApiScopesMessages);

  // A credential can outlive the scope it was issued with (a fork may drop one), so an unknown name
  // still renders — as itself — rather than blowing up the page.
  function describeScope(scope: string): string {
    if (descriptions?.[scope]) {
      return descriptions[scope];
    }

    if (!isApiScope(scope)) {
      return scope;
    }

    return tScopes.format.has(scope) ? tScopes.format(scope) : API_SCOPES[scope].description;
  }

  return (
    <ul className={cn("grid gap-x-8 gap-y-4 sm:grid-cols-2 xl:grid-cols-3", className)}>
      {[...scopes].sort(compareByCatalogOrder).map((scope) => (
        <li key={scope} className="flex flex-col gap-1">
          <ScopeToken scope={scope} />
          <span className="text-sm leading-snug">{describeScope(scope)}</span>
        </li>
      ))}
    </ul>
  );
}
