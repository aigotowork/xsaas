/** @aiPurpose Present ready, unavailable and loading docs chrome without constructing a content reader. */
import type { DocsNavigation } from "@xsaas/saas-server/modules/content/docs/index.ts";
import { ScrollArea } from "@xsaas/ui/components/layout/scroll-area.tsx";
import { Skeleton } from "@xsaas/ui/components/feedback/skeleton.tsx";
import { DocsRouteLinks } from "./docs-guide-links";
import { DocsSearch } from "./docs-search";
import { DocsSidebar } from "./docs-sidebar";
import { MobileDocsNav } from "./mobile-docs-nav";

/** @aiPurpose Render public docs chrome from its native reading projection. @aiUsage The async wrapper supplies navigation and translated heading/error labels; keep this frame inside the docs grid. */
export function DocsNavigationFrame({ navigation, heading, errorLabel }: { navigation: DocsNavigation; heading: string; errorLabel: string }) {
  const sidebarTree = navigation.state === "ready" ? navigation.nodes : [];
  const { iconBodyByKey } = navigation;

  return (
    <>
      <aside className="hidden border-r bg-muted/20 py-10 lg:block">
        {/* Definite height, not max-height: the ScrollArea viewport is `h-full`, which only
            resolves against a flex parent whose own height is definite. */}
        <div className="sticky top-10 flex h-[calc(100vh-5rem)] flex-col">
          <p className="mb-4 px-6 text-xs font-semibold uppercase tracking-widest text-muted-foreground">
            {heading}
          </p>
          <ScrollArea className="min-h-0 flex-1" viewportClassName="scroll-fade-y">
            <div className="flex flex-col gap-3">
              <div className="px-3">
                <DocsSearch registerHotkeys />
              </div>
              {/* Guides first, then the static reference and machine surfaces. */}
              {navigation.state === "unavailable" ? (
                <p role="status" className="px-3 text-sm text-muted-foreground">{errorLabel}</p>
              ) : <DocsSidebar nodes={sidebarTree} iconBodyByKey={iconBodyByKey} />}
              <div className="space-y-3 border-t px-3 pt-3">
                <DocsRouteLinks />
              </div>
            </div>
          </ScrollArea>
        </div>
      </aside>

      <div className="border-b px-4 py-4 lg:hidden">
        <div className="space-y-3">
          <p className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">
            {heading}
          </p>
          <div className="flex items-center gap-3">
            <DocsSearch className="h-11 flex-1 justify-start" />
            <MobileDocsNav nodes={sidebarTree} iconBodyByKey={iconBodyByKey} />
          </div>
        </div>
      </div>
    </>
  );
}

export function DocsNavigationChromeFallback() {
  // Kept synchronous (no getTranslations) because this is used directly as a
  // <Suspense fallback> element, which must resolve without awaiting a promise.
  // Omit the heading text — skeletons only — so we don't flash English copy
  // on non-default locales.
  return (
    <>
      <aside className="hidden border-r bg-muted/20 py-10 lg:block">
        {/* Definite height, not max-height: the ScrollArea viewport is `h-full`, which only
            resolves against a flex parent whose own height is definite. */}
        <div className="sticky top-10 flex h-[calc(100vh-5rem)] flex-col">
          <Skeleton className="mb-4 ml-6 h-3 w-28" />
          <ScrollArea className="min-h-0 flex-1" viewportClassName="scroll-fade-y">
            <div className="flex flex-col gap-3">
              <div className="space-y-3 px-3">
                <Skeleton className="h-10 w-full" />
                <Skeleton className="h-10 w-full" />
              </div>
              <div className="space-y-3 px-3">
                <Skeleton className="h-8 w-full" />
                <Skeleton className="h-8 w-11/12" />
                <Skeleton className="h-8 w-10/12" />
                <Skeleton className="h-8 w-9/12" />
              </div>
            </div>
          </ScrollArea>
        </div>
      </aside>

      <div className="border-b px-4 py-4 lg:hidden">
        <div className="space-y-3">
          <Skeleton className="h-3 w-28" />
          <div className="flex items-center gap-3">
            <Skeleton className="h-11 flex-1" />
            <Skeleton className="h-11 w-32" />
          </div>
        </div>
      </div>
    </>
  );
}
