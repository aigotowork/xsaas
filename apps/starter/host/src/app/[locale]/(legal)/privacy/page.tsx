
import { legalPrivacyMessages, legalPrivacymetaMessages } from "@xsaas/app/generated/i18n/messages.ts";
import { createApplicationSeoPageService } from "@xsaas/saas-server/composition/seo/index.ts";
import { readCodePageFacts } from "@xsaas/saas-server/modules/content/index.ts";
import { Metadata } from "next";
import { buttonVariants } from "@xsaas/ui/components/actions/button.tsx";
import { Link } from "@xsaas/saas-vinext/i18n/navigation.ts";
import { getMessages } from "@xsaas/i18n/translator.ts";
import { getServerConfig } from "@xsaas/app/config/server.ts";
import { type Locale } from "@xsaas/app/config/i18n/config.ts";
import { buildDeclaredPageMetadata } from "@xsaas/saas-server/modules/seo/output/index.ts";
import { buildPageGraph, JsonLd } from "@xsaas/saas-server/modules/seo/index.ts";
import { formatDate } from "@xsaas/saas-server/runtime/utils/formatting/format-date.ts";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: Locale }>;
}): Promise<Metadata> {
  const { locale } = await params;
  return buildDeclaredPageMetadata({ seo: createApplicationSeoPageService(), readCodePageFacts, pathname: "/privacy", locale });
}

const lastUpdated = new Date('2025-01-15T20:10:16.287Z')

export default async function PrivacyPage({
  params,
}: {
  params: Promise<{ locale: Locale }>;
}) {
  const { locale } = await params;
  const t = await getMessages({ locale, module: legalPrivacyMessages });
  const tMeta = await getMessages({ locale, module: legalPrivacymetaMessages });

  // `dateModified` is the one signal that matters on a policy page: it tells a crawler, and a
  // model summarising the terms, which revision it is reading.
  const graph = await buildPageGraph({
    locale,
    pathname: "/privacy",
    name: tMeta.title(),
    description: tMeta.description(),
    dateModified: lastUpdated,
  });

  const email = getServerConfig().email.replyTo

  return (
    <>
      <JsonLd graph={graph} />
      <h1 className="text-4xl font-bold text-foreground mb-8">{t.title()}</h1>

      <p className="text-muted-foreground mb-6">{t.lastUpdated( { date: formatDate(lastUpdated, locale) })}</p>

      <section className="mb-8">
        <h2 className="text-2xl font-semibold text-foreground mb-4">{t.informationWeCollect.heading()}</h2>
        <p className="text-muted-foreground">
          {t.informationWeCollect.body()}
        </p>
      </section>

      <section className="mb-8">
        <h2 className="text-2xl font-semibold text-foreground mb-4">{t.howWeUseInformation.heading()}</h2>
        <p className="text-muted-foreground">
          {t.howWeUseInformation.intro()}
        </p>
        <ul className="list-disc pl-6 mt-2 text-muted-foreground">
          <li>{t.howWeUseInformation.item1()}</li>
          <li>{t.howWeUseInformation.item2()}</li>
          <li>{t.howWeUseInformation.item3()}</li>
          <li>{t.howWeUseInformation.item4()}</li>
        </ul>
      </section>

      <section className="mb-8">
        <h2 className="text-2xl font-semibold text-foreground mb-4">{t.dataSecurity.heading()}</h2>
        <p className="text-muted-foreground">
          {t.dataSecurity.body()}
        </p>
      </section>

      {email && (
        <section className="mb-8">
          <h2 className="text-2xl font-semibold text-foreground mb-4">{t.contactUs.heading()}</h2>
          <p className="text-muted-foreground">
            {t.contactUs.body()}
            <br />
            {t.contactUs.email( { email })}
          </p>
        </section>
      )}

      <div className="mt-12 text-center">
        <Link href="/" className={buttonVariants()}>
          {t.returnToHome()}
        </Link>
      </div>
    </>
  );
}
