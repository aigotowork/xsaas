
import { publicSiteStatusMessages } from "@xsaas/app/generated/i18n/messages.ts";
import { createApplicationSeoPageService } from "@xsaas/saas-server/composition/seo/index.ts";
import { readCodePageFacts } from "@xsaas/saas-server/modules/content/index.ts";
/** @aiPurpose Distinguish an optional external status service from the Worker's limited liveness probe. */
import { ActivityIcon as Activity } from "@xsaas/ui/assets/families/icons/subjects.ts";
import { HelpIcon as CircleHelp } from "@xsaas/ui/assets/families/icons/feedback.ts";

import { PublicResourceLinks, PublicSection, PublicSteps } from "@xsaas/app/host/src/app/[locale]/(marketing)/_components/content-sections.tsx";
import { Alert, AlertDescription, AlertTitle } from "@xsaas/ui/components/feedback/alert.tsx";
import { buttonVariants } from "@xsaas/ui/components/actions/button.tsx";
import { publicSiteConfig } from "@xsaas/app/config/public-site.ts";
import { API_AUTH_DOCS_PATH, API_DOCS_PATH } from "@xsaas/app/config/constants.ts";
import type { Locale } from "@xsaas/app/config/i18n/config.ts";
import { Link } from "@xsaas/saas-vinext/i18n/navigation.ts";
import { getMessages } from "@xsaas/i18n/translator.ts";
import { PublicPageLayout } from "@xsaas/app/host/src/app/[locale]/(marketing)/_layouts/public-page.layout.tsx";
import { buildDeclaredPageMetadata } from "@xsaas/saas-server/modules/seo/output/index.ts";

/** @aiPurpose Use the public route declaration for localized SEO. @aiUsage Framework metadata entry receives the URL locale. */
export async function generateMetadata({ params }: { params: Promise<{ locale: Locale }> }) {
  const { locale } = await params;
  return buildDeclaredPageMetadata({ seo: createApplicationSeoPageService(), readCodePageFacts, pathname: "/status", locale });
}

/** @aiPurpose Offer honest monitoring information and recovery actions. @aiUsage Public localized route; no polling or dependency-health inference is performed. */
export default async function StatusPage({ params }: { params: Promise<{ locale: Locale }> }) {
  const { locale } = await params;
  const t = await getMessages({ locale, module: publicSiteStatusMessages });
  const { statusUrl } = publicSiteConfig;

  return (
    <PublicPageLayout
      eyebrow={t.eyebrow()}
      title={t.title()}
      description={t.description()}
      actions={
        <>
          {statusUrl && <a href={statusUrl} className={buttonVariants()}>{t.externalAction()}</a>}
          <Link href="/feedback" className={buttonVariants({ variant: statusUrl ? "outline" : "default" })}>{t.reportAction()}</Link>
        </>
      }
    >
      <Alert role="note">
        <CircleHelp aria-hidden="true" className="size-4" />
        <AlertTitle aria-level={2}>{t.format(statusUrl ? "externalTitle" : "unmonitoredTitle")}</AlertTitle>
        <AlertDescription>{t.format(statusUrl ? "externalDescription" : "unmonitoredDescription")}</AlertDescription>
      </Alert>
      <PublicSection id="worker-probe" title={t.probeTitle()} description={t.probeDescription()}>
        <div className="grid gap-6 rounded-lg border border-border p-6 sm:grid-cols-[auto_1fr] sm:p-8">
          <Activity aria-hidden="true" className="size-6 text-muted-foreground" />
          <div className="flex min-w-0 flex-col items-start gap-4">
            <h3 className="font-semibold">{t.probeScopeTitle()}</h3>
            <p className="max-w-3xl text-sm leading-7 text-muted-foreground">{t.probeScopeDescription()}</p>
            <a href="/_worker/health" className={buttonVariants({ variant: "outline" })}>{t.probeAction()}</a>
            <code className="break-all font-mono text-xs text-muted-foreground">/_worker/health</code>
          </div>
        </div>
      </PublicSection>
      <PublicSection id="troubleshooting" title={t.helpTitle()} description={t.helpDescription()}>
        <PublicSteps steps={[
          { title: t.steps.retry.title(), description: t.steps.retry.description() },
          { title: t.steps.access.title(), description: t.steps.access.description() },
          { title: t.steps.report.title(), description: t.steps.report.description() },
        ]} />
      </PublicSection>
      <PublicSection id="resources" title={t.resourcesTitle()}>
        <PublicResourceLinks links={[
          { href: API_AUTH_DOCS_PATH, title: t.resources.auth.title(), description: t.resources.auth.description() },
          { href: API_DOCS_PATH, title: t.resources.api.title(), description: t.resources.api.description() },
          { href: "/contact", title: t.resources.contact.title(), description: t.resources.contact.description() },
          { href: "/security", title: t.resources.security.title(), description: t.resources.security.description() },
        ]} />
      </PublicSection>
    </PublicPageLayout>
  );
}
