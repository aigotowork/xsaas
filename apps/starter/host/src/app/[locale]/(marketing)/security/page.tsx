
import { publicSiteSecurityMessages } from "@xsaas/app/generated/i18n/messages.ts";
import { createApplicationSeoPageService } from "@xsaas/saas-server/composition/seo/index.ts";
import { readCodePageFacts } from "@xsaas/saas-server/modules/content/index.ts";
/** @aiPurpose Describe source-backed safeguards and a practical private vulnerability reporting path. */
import { PasskeyIcon as Fingerprint, CredentialIcon as KeyRound, SecureAccessIcon as LockKeyhole, TeamIcon as Users, WorkflowIcon as Workflow } from "@xsaas/ui/assets/families/icons/subjects.ts";
import { TrustedIcon as ShieldCheck } from "@xsaas/ui/assets/families/icons/feedback.ts";

import { PublicFeatureGrid, PublicResourceLinks, PublicSection, PublicSteps } from "@xsaas/app/host/src/app/[locale]/(marketing)/_components/content-sections.tsx";
import { Alert, AlertDescription, AlertTitle } from "@xsaas/ui/components/feedback/alert.tsx";
import { buttonVariants } from "@xsaas/ui/components/actions/button.tsx";
import { publicSiteConfig } from "@xsaas/app/config/public-site.ts";
import { API_AUTH_DOCS_PATH, GITHUB_REPO_URL, MCP_DOCS_PATH } from "@xsaas/app/config/constants.ts";
import type { Locale } from "@xsaas/app/config/i18n/config.ts";
import { Link } from "@xsaas/saas-vinext/i18n/navigation.ts";
import { getMessages } from "@xsaas/i18n/translator.ts";
import { PublicPageLayout } from "@xsaas/app/host/src/app/[locale]/(marketing)/_layouts/public-page.layout.tsx";
import { buildDeclaredPageMetadata } from "@xsaas/saas-server/modules/seo/output/index.ts";

/** @aiPurpose Use the public route declaration for localized SEO. @aiUsage Framework metadata entry receives the URL locale. */
export async function generateMetadata({ params }: { params: Promise<{ locale: Locale }> }) {
  const { locale } = await params;
  return buildDeclaredPageMetadata({ seo: createApplicationSeoPageService(), readCodePageFacts, pathname: "/security", locale });
}

/** @aiPurpose Present verifiable controls and responsible report preparation. @aiUsage Public localized route; optional security email otherwise falls back to feedback. */
export default async function SecurityPage({ params }: { params: Promise<{ locale: Locale }> }) {
  const { locale } = await params;
  const t = await getMessages({ locale, module: publicSiteSecurityMessages });
  const { securityEmail } = publicSiteConfig;

  return (
    <PublicPageLayout
      eyebrow={t.eyebrow()}
      title={t.title()}
      description={t.description()}
      actions={
        <>
          {securityEmail ? (
            <a href={`mailto:${securityEmail}`} className={buttonVariants()}>{t.reportAction()}</a>
          ) : (
            <Link href="/feedback" className={buttonVariants()}>{t.reportAction()}</Link>
          )}
          <Link href={API_AUTH_DOCS_PATH} className={buttonVariants({ variant: "outline" })}>{t.authAction()}</Link>
        </>
      }
    >
      <PublicSection id="safeguards" title={t.controlsTitle()} description={t.controlsDescription()}>
        <PublicFeatureGrid items={[
          { icon: LockKeyhole, title: t.controls.passwords.title(), description: t.controls.passwords.description() },
          { icon: Fingerprint, title: t.controls.passkeys.title(), description: t.controls.passkeys.description() },
          { icon: KeyRound, title: t.controls.sessions.title(), description: t.controls.sessions.description() },
          { icon: Users, title: t.controls.authorization.title(), description: t.controls.authorization.description() },
          { icon: ShieldCheck, title: t.controls.credentials.title(), description: t.controls.credentials.description() },
          { icon: Workflow, title: t.controls.validation.title(), description: t.controls.validation.description() },
        ]} />
      </PublicSection>
      <PublicSection id="report" title={t.reportTitle()} description={t.reportDescription()}>
        <PublicSteps steps={[
          { title: t.steps.prepare.title(), description: t.steps.prepare.description() },
          { title: t.steps.send.title(), description: t.steps.send.description() },
          { title: t.steps.coordinate.title(), description: t.steps.coordinate.description() },
        ]} />
        <Alert role="note">
          <AlertTitle aria-level={3}>{t.format(securityEmail ? "channelTitle" : "fallbackTitle")}</AlertTitle>
          <AlertDescription>
            {securityEmail ? <a href={`mailto:${securityEmail}`} className="break-all underline underline-offset-4">{securityEmail}</a> : t.fallbackDescription()}
          </AlertDescription>
        </Alert>
      </PublicSection>
      <PublicSection id="scope" title={t.scopeTitle()} description={t.scopeDescription()}>
        <PublicResourceLinks links={[
          { href: GITHUB_REPO_URL, title: t.resources.source.title(), description: t.resources.source.description() },
          { href: API_AUTH_DOCS_PATH, title: t.resources.auth.title(), description: t.resources.auth.description() },
          { href: MCP_DOCS_PATH, title: t.resources.mcp.title(), description: t.resources.mcp.description() },
          { href: "/privacy", title: t.resources.privacy.title(), description: t.resources.privacy.description() },
        ]} />
      </PublicSection>
    </PublicPageLayout>
  );
}
