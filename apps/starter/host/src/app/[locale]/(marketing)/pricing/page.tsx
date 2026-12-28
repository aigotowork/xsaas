
import { publicSitePricingMessages } from "@xsaas/app/generated/i18n/messages.ts";
import { createApplicationPublicPricingReader } from "@xsaas/saas-server/composition/content/public-site.ts";
import { createApplicationSeoPageService } from "@xsaas/saas-server/composition/seo/index.ts";
import { readCodePageFacts } from "@xsaas/saas-server/modules/content/index.ts";
import { ContinueIcon as ArrowRight } from "@xsaas/ui/assets/families/icons/navigation.ts";
import { Alert, AlertDescription, AlertTitle } from "@xsaas/ui/components/feedback/alert.tsx";
import { Button } from "@xsaas/ui/components/actions/button.tsx";
import { PricingCard, PricingOffers } from "@xsaas/app/host/src/app/[locale]/(marketing)/pricing/_components/pricing-offers.tsx";
import { PricingFaq } from "@xsaas/app/host/src/app/[locale]/(marketing)/pricing/_components/pricing-faq.tsx";
import { PricingPeriods } from "@xsaas/app/host/src/app/[locale]/(marketing)/pricing/_components/pricing-periods.tsx";
import type { Locale } from "@xsaas/app/config/i18n/config.ts";
import { Link } from "@xsaas/saas-vinext/i18n/navigation.ts";
import { getMessages } from "@xsaas/i18n/translator.ts";
import { PublicPageLayout } from "@xsaas/app/host/src/app/[locale]/(marketing)/_layouts/public-page.layout.tsx";

import { buildDeclaredPageMetadata } from "@xsaas/saas-server/modules/seo/output/index.ts";
import { definitionKey } from "@xsaas/saas-server/modules/billing/catalog/index.ts";

export async function generateMetadata({ params }: { params: Promise<{ locale: Locale }> }) {
  const { locale } = await params;
  return buildDeclaredPageMetadata({ seo: createApplicationSeoPageService(), readCodePageFacts, pathname: "/pricing", locale });
}

export default async function PricingPage({ params }: { params: Promise<{ locale: Locale }> }) {
  const { locale } = await params;
  const [t, pricing] = await Promise.all([
    getMessages({ locale, module: publicSitePricingMessages }),
    createApplicationPublicPricingReader().read({ locale }),
  ]);
  const oneTime = pricing.products.filter(({ category }) => category === "one_time");
  return (
    <PublicPageLayout
      eyebrow={t.eyebrow()}
      title={t.title()}
      description={t.description()}
      actions={(
        <>
          <Button render={<Link href="/sign-in?redirect=%2Fdashboard%2Fbilling" />}>
            {t.signIn()}<ArrowRight data-icon="inline-end" aria-hidden="true" />
          </Button>
          <Button variant="outline" render={<Link href="/contact" />}>{t.contactAction()}</Button>
        </>
      )}
    >
      <div className="flex min-w-0 flex-col gap-16">
        {(!pricing.billingEnabled || !pricing.checkoutEnabled) && (
          <Alert role="note">
            <AlertTitle>{t.format(pricing.billingEnabled ? "checkoutPausedTitle" : "billingDisabledTitle")}</AlertTitle>
            <AlertDescription>
              {t.format(pricing.billingEnabled ? "checkoutPausedDescription" : "billingDisabledDescription")}
              {" "}<Link href="/contact" className="underline underline-offset-4">{t.contactAction()}</Link>
            </AlertDescription>
          </Alert>
        )}
        {pricing.products.length === 0 && (
          <Alert role="note">
            <AlertTitle>{t.emptyTitle()}</AlertTitle>
            <AlertDescription>{t.emptyDescription()}</AlertDescription>
          </Alert>
        )}
        <PricingPeriods periods={pricing.intervals.map((interval) => ({
          value: interval,
          content: <PricingOffers products={pricing.products} interval={interval} locale={locale} />,
        }))} />
        {oneTime.length > 0 && (
          <section aria-labelledby="one-time-pricing" className="flex flex-col gap-6">
            <div className="flex flex-col gap-3">
              <h2 id="one-time-pricing" className="font-display text-3xl font-semibold tracking-tight">{t.oneTimeTitle()}</h2>
              <p className="max-w-2xl text-sm leading-7 text-muted-foreground">{t.oneTimeDescription()}</p>
            </div>
            <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
              {oneTime.map((offer) => <PricingCard key={definitionKey(offer.product)} offer={offer} locale={locale} />)}
            </div>
          </section>
        )}
        <PricingFaq locale={locale} />
      </div>
    </PublicPageLayout>
  );
}
