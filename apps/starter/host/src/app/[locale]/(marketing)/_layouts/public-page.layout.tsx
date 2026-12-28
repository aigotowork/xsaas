/** @aiPurpose Give public information pages a shared introduction and responsive content frame. */
import type { ReactNode } from "react";

/** @aiPurpose Arrange public page copy and actions without owning business content. @aiUsage Compose inside SiteShell, which supplies the page's main landmark. @aiLayout A grid-backed introduction precedes a bounded, vertically spaced content region. */
export function PublicPageLayout({
  eyebrow,
  title,
  description,
  actions,
  children,
}: PublicPageLayoutProps) {
  return (
    <div className="bg-background">
      <header className="relative isolate overflow-hidden border-b border-border">
        <div aria-hidden="true" className="bg-grid pointer-events-none absolute inset-0 -z-10 opacity-40" />
        <div className="container mx-auto flex max-w-6xl flex-col items-start gap-6 px-6 py-16 sm:py-20 lg:px-8">
          {eyebrow && (
            <p className="border-l-2 border-edge pl-3 text-sm font-medium text-muted-foreground">
              {eyebrow}
            </p>
          )}
          <h1 className="max-w-4xl text-balance font-display text-4xl font-semibold tracking-tight sm:text-5xl lg:text-6xl">
            {title}
          </h1>
          <p className="max-w-2xl text-pretty text-lg leading-8 text-muted-foreground">
            {description}
          </p>
          {actions && <div className="flex w-full flex-col gap-3 sm:w-auto sm:flex-row sm:flex-wrap">{actions}</div>}
        </div>
      </header>
      <div className="container mx-auto flex max-w-6xl flex-col gap-16 px-6 py-14 sm:gap-20 sm:py-20 lg:px-8">
        {children}
      </div>
    </div>
  );
}

interface PublicPageLayoutProps {
  eyebrow?: string;
  title: string;
  description: string;
  actions?: ReactNode;
  children: ReactNode;
}
