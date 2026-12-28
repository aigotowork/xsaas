/** @aiPurpose Compose public capabilities, practical steps and linked resources with semantic hierarchy. */
import { VisitIcon as ArrowUpRight } from "@xsaas/ui/assets/families/icons/navigation.ts";
import { type SemanticIcon } from "@xsaas/ui/assets/vectors/index.tsx";
import type { ReactNode } from "react";

import { Link } from "@xsaas/saas-vinext/i18n/navigation.ts";

/** @aiPurpose Group a public page's next question under a linkable heading. @aiUsage Supply a stable page-local id and place content beneath its heading. */
export function PublicSection({ id, title, description, children }: PublicSectionProps) {
  return (
    <section id={id} aria-labelledby={`${id}-title`} className="flex flex-col gap-8">
      <div className="flex max-w-2xl flex-col gap-3">
        <h2 id={`${id}-title`} className="text-balance font-display text-2xl font-semibold tracking-tight sm:text-3xl">
          {title}
        </h2>
        {description && <p className="text-pretty leading-7 text-muted-foreground">{description}</p>}
      </div>
      {children}
    </section>
  );
}

/** @aiPurpose Explain related product capabilities without adding interactive state. @aiUsage Place beneath a section heading; each item supplies a distinct capability and decorative icon. */
export function PublicFeatureGrid({ items }: { items: readonly PublicFeature[] }) {
  return (
    <div className="grid gap-x-10 gap-y-9 sm:grid-cols-2 lg:grid-cols-3">
      {items.map(({ title, description, icon: Icon }) => (
        <article key={title} className="flex min-w-0 flex-col items-start gap-3">
          <Icon aria-hidden="true" className="size-6 text-edge" />
          <h3 className="text-lg font-semibold tracking-tight">{title}</h3>
          <p className="text-sm leading-7 text-muted-foreground">{description}</p>
        </article>
      ))}
    </div>
  );
}

/** @aiPurpose Make a short process readable in its execution order. @aiUsage Supply localized titles and guidance; numbering is presentational and the list preserves order. */
export function PublicSteps({ steps }: { steps: readonly PublicStep[] }) {
  return (
    <ol className="flex flex-col divide-y divide-border border-y border-border">
      {steps.map(({ title, description }, index) => (
        <li key={title} className="grid gap-3 py-6 sm:grid-cols-[3rem_1fr] sm:gap-6">
          <span aria-hidden="true" className="font-mono text-sm text-muted-foreground">{String(index + 1).padStart(2, "0")}</span>
          <div className="flex max-w-3xl flex-col gap-2">
            <h3 className="font-semibold">{title}</h3>
            <p className="text-sm leading-7 text-muted-foreground">{description}</p>
          </div>
        </li>
      ))}
    </ol>
  );
}

/** @aiPurpose Connect explanatory copy to existing pages and operator-owned destinations. @aiUsage Internal links retain the active locale; absolute and mailto links use native anchors. */
export function PublicResourceLinks({ links }: { links: readonly PublicResource[] }) {
  return (
    <ul className="grid gap-4 sm:grid-cols-2">
      {links.map(({ href, title, description }) => {
        const className = "flex h-full min-w-0 items-start justify-between gap-4 rounded-lg border border-border p-6 transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transition-none";
        const content = (
          <>
            <span className="flex min-w-0 flex-col gap-2">
              <span className="font-semibold">{title}</span>
              <span className="text-sm leading-6 text-muted-foreground">{description}</span>
            </span>
            <ArrowUpRight aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
          </>
        );

        return (
          <li key={href}>
            {href.startsWith("/") ? (
              <Link href={href} className={className}>{content}</Link>
            ) : (
              <a href={href} className={className}>{content}</a>
            )}
          </li>
        );
      })}
    </ul>
  );
}

interface PublicSectionProps {
  id: string;
  title: string;
  description?: string;
  children: ReactNode;
}

interface PublicStep {
  title: string;
  description: string;
}

interface PublicFeature extends PublicStep {
  icon: SemanticIcon;
}

interface PublicResource extends PublicStep {
  href: string;
}
