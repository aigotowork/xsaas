
import { landingmetaMessages } from "@xsaas/app/generated/i18n/messages.ts";
import { createApplicationSeoPageService } from "@xsaas/saas-server/composition/seo/index.ts";
import { readCodePageFacts } from "@xsaas/saas-server/modules/content/index.ts";
import { Metadata } from "next";
import { getMessages } from "@xsaas/i18n/translator.ts";
import { Hero } from "@xsaas/app/host/src/app/[locale]/(marketing)/_components/landing/hero.tsx";
import { Stack } from "@xsaas/app/host/src/app/[locale]/(marketing)/_components/landing/stack.tsx";
import { Features } from "@xsaas/app/host/src/app/[locale]/(marketing)/_components/landing/features.tsx";
import { CallToAction } from "@xsaas/app/host/src/app/[locale]/(marketing)/_components/landing/cta.tsx";
import { FAQ } from "@xsaas/app/host/src/app/[locale]/(marketing)/_components/landing/faq.tsx";
import { type Locale } from "@xsaas/app/config/i18n/config.ts";
import { buildDeclaredPageMetadata } from "@xsaas/saas-server/modules/seo/output/index.ts";
import { buildFaqQuestions, buildPageGraph, JsonLd } from "@xsaas/saas-server/modules/seo/index.ts";


export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: Locale }>;
}): Promise<Metadata> {
  const { locale } = await params;
  return buildDeclaredPageMetadata({ seo: createApplicationSeoPageService(), readCodePageFacts, pathname: "/", locale });
}

export default async function Home({
  params,
}: {
  params: Promise<{ locale: Locale }>;
}) {
  const { locale } = await params;
  const [t, faqQuestions] = await Promise.all([
    getMessages({ locale, module: landingmetaMessages }),
    buildFaqQuestions(locale),
  ]);

  // The page is typed `FAQPage` as well as `WebPage` because its question list is the one part an
  // answer engine can lift verbatim; the questions are the same ones the accordion renders.
  const graph = await buildPageGraph({
    locale,
    pathname: "/",
    name: t.title(),
    description: t.description(),
    pageTypes: ["FAQPage"],
    mainEntity: faqQuestions,
  });

  return (
    <>
      <JsonLd graph={graph} />
      <Hero locale={locale} />
      <Stack locale={locale} />
      <Features locale={locale} />
      <CallToAction />
      <FAQ locale={locale} />
    </>
  );
}
