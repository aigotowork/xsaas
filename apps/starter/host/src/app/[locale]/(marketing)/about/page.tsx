
import { publicSiteAboutMessages } from "@xsaas/app/generated/i18n/messages.ts";
import { createApplicationSeoPageService } from "@xsaas/saas-server/composition/seo/index.ts";
import { readCodePageFacts } from "@xsaas/saas-server/modules/content/index.ts";
/** @aiPurpose Explain the template's real foundation and the responsibilities of a derived product. */
import { ModulesIcon as Blocks, CodeIcon as Code2, LanguageIcon as Globe, CredentialIcon as KeyRound, LayersIcon as Layers3, TeamIcon as Users } from "@xsaas/ui/assets/families/icons/subjects.ts";

import { PublicFeatureGrid, PublicResourceLinks, PublicSection, PublicSteps } from "@xsaas/app/host/src/app/[locale]/(marketing)/_components/content-sections.tsx";
import { buttonVariants } from "@xsaas/ui/components/actions/button.tsx";
import { GITHUB_REPO_URL, SITE_NAME } from "@xsaas/app/config/constants.ts";
import type { Locale } from "@xsaas/app/config/i18n/config.ts";
import { Link } from "@xsaas/saas-vinext/i18n/navigation.ts";
import { getMessages } from "@xsaas/i18n/translator.ts";
import { PublicPageLayout } from "@xsaas/app/host/src/app/[locale]/(marketing)/_layouts/public-page.layout.tsx";
import { buildDeclaredPageMetadata } from "@xsaas/saas-server/modules/seo/output/index.ts";

/** @aiPurpose Use the public route declaration for localized SEO. @aiUsage Framework metadata entry receives the URL locale. */
export async function generateMetadata({ params }: { params: Promise<{ locale: Locale }> }) {
  const { locale } = await params;
  return buildDeclaredPageMetadata({ seo: createApplicationSeoPageService(), readCodePageFacts, pathname: "/about", locale });
}

/** @aiPurpose Help visitors understand and adapt the source-backed SaaS foundation. @aiUsage Public localized route; content makes no customer or operator claims. */
export default async function AboutPage({ params }: { params: Promise<{ locale: Locale }> }) {
  const { locale } = await params;
  const t = await getMessages({ locale, module: publicSiteAboutMessages });

  return (
    <PublicPageLayout
      eyebrow={t.eyebrow( { siteName: SITE_NAME })}
      title={t.title()}
      description={t.description()}
      actions={
        <>
          <a href={GITHUB_REPO_URL} className={buttonVariants()}>{t.sourceAction()}</a>
          <Link href="/docs" className={buttonVariants({ variant: "outline" })}>{t.docsAction()}</Link>
        </>
      }
    >
      <PublicSection id="foundation" title={t.foundationTitle()} description={t.foundationDescription()}>
        <PublicFeatureGrid items={[
          { icon: Layers3, title: t.features.runtime.title(), description: t.features.runtime.description() },
          { icon: KeyRound, title: t.features.identity.title(), description: t.features.identity.description() },
          { icon: Users, title: t.features.workspaces.title(), description: t.features.workspaces.description() },
          { icon: Blocks, title: t.features.billing.title(), description: t.features.billing.description() },
          { icon: Code2, title: t.features.api.title(), description: t.features.api.description() },
          { icon: Globe, title: t.features.content.title(), description: t.features.content.description() },
        ]} />
      </PublicSection>
      <PublicSection id="make-it-yours" title={t.adaptTitle()} description={t.adaptDescription()}>
        <PublicSteps steps={[
          { title: t.steps.define.title(), description: t.steps.define.description() },
          { title: t.steps.configure.title(), description: t.steps.configure.description() },
          { title: t.steps.operate.title(), description: t.steps.operate.description() },
        ]} />
      </PublicSection>
      <PublicSection id="explore" title={t.resourcesTitle()}>
        <PublicResourceLinks links={[
          { href: "/security", title: t.resources.security.title(), description: t.resources.security.description() },
          { href: "/contact", title: t.resources.contact.title(), description: t.resources.contact.description() },
        ]} />
      </PublicSection>
    </PublicPageLayout>
  );
}
