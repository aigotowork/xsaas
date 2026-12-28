"use client";
import { clientApiScopeSummaryMessages } from "@xsaas/app/generated/i18n/messages.ts";


import { NextIcon as ChevronRight } from "@xsaas/ui/assets/families/icons/navigation.ts";
import { useFormatter, useMessages } from "@xsaas/i18n/client.ts";

import { ApiScopeGrid } from "@xsaas/saas-client/features/api-access/scopes/api-scope-grid.tsx";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@xsaas/ui/components/layout/collapsible.tsx";
import { summarizeApiScopes } from "@xsaas/saas-server/runtime/operation/scope-summary.ts";
import { cn } from "@xsaas/ui/lib/utils.ts";

// The collapsed reading of a grant: one sentence saying how far the credential reaches, with the
// full per-scope grid a click away. Ten described scopes per credential is what made the list
// unreadable, and the sentence answers the question a person actually scans for.
/** @aiPurpose Reveal the exact permissions attached to a credential.
 * @aiUsage Supply canonical scope IDs and explicit descriptions for scopes outside the public catalog. */
export function ApiScopeDisclosure({
  scopes,
  teamId,
  descriptions,
  className,
}: {
  scopes: string[];
  /** The credential's audience; "full access" is measured against what that audience may hold. */
  teamId?: string | null;
  /** Copy for scopes outside the public catalog; the internal catalog is `server-only`. */
  descriptions?: Record<string, string>;
  className?: string;
}) {
  const t = useMessages(clientApiScopeSummaryMessages);
  const format = useFormatter();
  const summary = summarizeApiScopes({ scopes, teamId });

  // A fork's scope names a resource the catalog does not know; the raw prefix still reads.
  function resourceName(resource: string): string {
    const key = resource as Parameters<typeof t.resources.format>[0];

    return t.resources.format.has(key) ? t.resources.format(key) : resource;
  }

  function headlineFor(): string {
    if (summary.isFullAccess) {
      return t.fullAccess();
    }

    // No resource left means the grant reaches nothing this credential's audience may use, so the
    // "Access to {resources}" sentence would name an empty list.
    if (summary.resources.length === 0) {
      return t.noAccess();
    }

    const resources = format.list(summary.resources.map(resourceName));

    return t.format(summary.isReadOnly ? "readOnlyAccess" : "partialAccess", { resources });
  }

  const headline = headlineFor();

  return (
    <Collapsible className={cn("group/scopes", className)}>
      <CollapsibleTrigger className="-ml-1 flex max-w-full items-center gap-x-2 gap-y-0.5 rounded-md py-1 pl-1 pr-2 text-left text-sm transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
        <ChevronRight
          aria-hidden
          className="size-4 shrink-0 text-muted-foreground transition-transform duration-200 group-data-open/scopes:rotate-90 motion-reduce:transition-none"
        />
        <span className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
          <span className="font-medium">{headline}</span>
          <span className="text-xs text-muted-foreground">
            {t.scopeCount( { count: summary.scopeCount })}
          </span>
        </span>
      </CollapsibleTrigger>
      <CollapsibleContent>
        <ApiScopeGrid scopes={scopes} descriptions={descriptions} className="mt-3 pl-6" />
      </CollapsibleContent>
    </Collapsible>
  );
}
