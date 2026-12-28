
import { publicSiteContactMessages } from "@xsaas/app/generated/i18n/messages.ts";
import { createApplicationSeoPageService } from "@xsaas/saas-server/composition/seo/index.ts";
import { readCodePageFacts } from "@xsaas/saas-server/modules/content/index.ts";
/** @aiPurpose Connect visitors to existing feedback and configured public contact channels. */
import { QuestionDocumentIcon as FileQuestion, MessageIcon as MessageSquare } from "@xsaas/ui/assets/families/icons/subjects.ts";
import { TrustedIcon as ShieldCheck } from "@xsaas/ui/assets/families/icons/feedback.ts";

import { PublicFeatureGrid, PublicResourceLinks, PublicSection, PublicSteps } from "@xsaas/app/host/src/app/[locale]/(marketing)/_components/content-sections.tsx";
import { Alert, AlertDescription, AlertTitle } from "@xsaas/ui/components/feedback/alert.tsx";
import { buttonVariants } from "@xsaas/ui/components/actions/button.tsx";
import { publicSiteConfig } from "@xsaas/app/config/public-site.ts";
import type { Locale } from "@xsaas/app/config/i18n/config.ts";
import { Link } from "@xsaas/saas-vinext/i18n/navigation.ts";
import { getMessages } from "@xsaas/i18n/translator.ts";
import { PublicPageLayout } from "@xsaas/app/host/src/app/[locale]/(marketing)/_layouts/public-page.layout.tsx";
import { buildDeclaredPageMetadata } from "@xsaas/saas-server/modules/seo/output/index.ts";

/** @aiPurpose Use the public route declaration for localized SEO. @aiUsage Framework metadata entry receives the URL locale. */
export async function generateMetadata({ params }: { params: Promise<{ locale: Locale }> }) {
  const { locale } = await params;
  return buildDeclaredPageMetadata({ seo: createApplicationSeoPageService(), readCodePageFacts, pathname: "/contact", locale });
}

/** @aiPurpose Give visitors usable contact paths without promising a response time. @aiUsage Public localized route; the existing feedback flow owns submission. */
export default async function ContactPage({ params }: { params: Promise<{ locale: Locale }> }) {
  const { locale } = await params;
  const t = await getMessages({ locale, module: publicSiteContactMessages });
  const { contactEmail } = publicSiteConfig;

  return (
    <PublicPageLayout
      eyebrow={t.eyebrow()}
      title={t.title()}
      description={t.description()}
      actions={
        <>
          <Link href="/feedback" className={buttonVariants()}>{t.feedbackAction()}</Link>
          {contactEmail && <a href={`mailto:${contactEmail}`} className={buttonVariants({ variant: "outline" })}>{t.emailAction()}</a>}
        </>
      }
    >
      <PublicSection id="contact-options" title={t.optionsTitle()} description={t.optionsDescription()}>
        <PublicFeatureGrid items={[
          { icon: MessageSquare, title: t.topics.feedback.title(), description: t.topics.feedback.description() },
          { icon: FileQuestion, title: t.topics.help.title(), description: t.topics.help.description() },
          { icon: ShieldCheck, title: t.topics.security.title(), description: t.topics.security.description() },
        ]} />
        <Alert role="note">
          <AlertTitle aria-level={3}>{t.format(contactEmail ? "emailTitle" : "fallbackTitle")}</AlertTitle>
          <AlertDescription>
            {contactEmail ? <a href={`mailto:${contactEmail}`} className="break-all underline underline-offset-4">{contactEmail}</a> : t.fallbackDescription()}
          </AlertDescription>
        </Alert>
      </PublicSection>
      <PublicSection id="useful-report" title={t.reportTitle()} description={t.reportDescription()}>
        <PublicSteps steps={[
          { title: t.steps.context.title(), description: t.steps.context.description() },
          { title: t.steps.reproduce.title(), description: t.steps.reproduce.description() },
          { title: t.steps.reply.title(), description: t.steps.reply.description() },
        ]} />
      </PublicSection>
      <PublicSection id="self-service" title={t.resourcesTitle()}>
        <PublicResourceLinks links={[
          { href: "/docs", title: t.resources.docs.title(), description: t.resources.docs.description() },
          { href: "/security", title: t.resources.security.title(), description: t.resources.security.description() },
          { href: "/status", title: t.resources.status.title(), description: t.resources.status.description() },
          { href: "/privacy", title: t.resources.privacy.title(), description: t.resources.privacy.description() },
        ]} />
      </PublicSection>
    </PublicPageLayout>
  );
}
