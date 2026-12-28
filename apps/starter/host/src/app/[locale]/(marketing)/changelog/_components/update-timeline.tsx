
import { publicSiteChangelogMessages } from "@xsaas/app/generated/i18n/messages.ts";
import "server-only";

import { VisitIcon as ArrowUpRight } from "@xsaas/ui/assets/families/icons/navigation.ts";
import { API_AUTH_DOCS_PATH, MCP_DOCS_PATH } from "@xsaas/app/config/constants.ts";
import { Badge } from "@xsaas/ui/components/data-display/badge.tsx";
import type { Locale } from "@xsaas/app/config/i18n/config.ts";
import { Link } from "@xsaas/saas-vinext/i18n/navigation.ts";
import { getMessages } from "@xsaas/i18n/translator.ts";

export async function UpdateTimeline({ locale }: { locale: Locale }) {
  const t = await getMessages({ locale, module: publicSiteChangelogMessages });

  return (
    <section aria-labelledby="updates-timeline-title" className="flex flex-col gap-8">
      <div className="flex flex-col gap-2">
        <h2 id="updates-timeline-title" className="font-display text-2xl font-semibold tracking-tight sm:text-3xl">
          {t.timelineTitle()}
        </h2>
        <p className="max-w-2xl text-sm leading-7 text-muted-foreground">{t.timelineDescription()}</p>
      </div>
      <ol className="ml-2 border-l border-border pl-6 sm:pl-10">
        <li className="relative pb-2">
          <span aria-hidden className="absolute -left-[calc(1.5rem+5px)] top-2 size-2.5 rounded-full bg-edge sm:-left-[calc(2.5rem+5px)]" />
          <article aria-labelledby="template-baseline-title" className="flex flex-col gap-6">
            <div className="flex flex-col items-start gap-4">
              <Badge variant="outline">{t.baseline.badge()}</Badge>
              <h3 id="template-baseline-title" className="font-display text-2xl font-semibold tracking-tight sm:text-3xl">
                {t.baseline.title()}
              </h3>
              <p className="max-w-3xl leading-8 text-muted-foreground">{t.baseline.description()}</p>
            </div>
            <ul className="grid gap-x-10 gap-y-8 sm:grid-cols-2">
              {BASELINE_CAPABILITIES.map(({ id, href }) => (
                <li key={id} className="flex flex-col items-start gap-2">
                  <h4 className="font-medium">{t.format(`baseline.${id}.title`)}</h4>
                  <p className="text-sm leading-7 text-muted-foreground">{t.format(`baseline.${id}.description`)}</p>
                  <Link
                    href={href}
                   
                    className="inline-flex items-center gap-1.5 rounded-sm text-sm font-medium underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    {t.format(`baseline.${id}.link`)}
                    <ArrowUpRight aria-hidden className="size-4" />
                  </Link>
                </li>
              ))}
            </ul>
          </article>
        </li>
      </ol>
    </section>
  );
}

const BASELINE_CAPABILITIES = [
  { id: "identity", href: API_AUTH_DOCS_PATH },
  { id: "workspaces", href: "/pricing" },
  { id: "developers", href: MCP_DOCS_PATH },
  { id: "content", href: "/docs" },
] as const;
