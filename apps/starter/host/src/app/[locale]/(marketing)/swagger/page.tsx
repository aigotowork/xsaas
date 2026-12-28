
import { publicSiteSwaggerMessages } from "@xsaas/app/generated/i18n/messages.ts";
import { createApplicationSeoPageService } from "@xsaas/saas-server/composition/seo/index.ts";
import { readCodePageFacts } from "@xsaas/saas-server/modules/content/index.ts";
/** @aiPurpose Compose the standalone localized Swagger browser outside the document hierarchy. */
import type { Metadata } from "next";
import { ContinueIcon as ArrowRight } from "@xsaas/ui/assets/families/icons/navigation.ts";
import { DownloadIcon as Download } from "@xsaas/ui/assets/families/icons/actions.ts";
import { TrustedIcon as ShieldCheck } from "@xsaas/ui/assets/families/icons/feedback.ts";

import { Alert, AlertDescription, AlertTitle } from "@xsaas/ui/components/feedback/alert.tsx";
import { buttonVariants } from "@xsaas/ui/components/actions/button.tsx";
import { API_AUTH_DOCS_PATH, API_DOCS_PATH, API_OPENAPI_SPEC_PATH, API_SWAGGER_PATH } from "@xsaas/app/config/constants.ts";
import type { Locale } from "@xsaas/app/config/i18n/config.ts";
import { Link } from "@xsaas/saas-vinext/i18n/navigation.ts";
import { getMessages } from "@xsaas/i18n/translator.ts";
import { PublicPageLayout } from "@xsaas/app/host/src/app/[locale]/(marketing)/_layouts/public-page.layout.tsx";
import { buildDeclaredPageMetadata } from "@xsaas/saas-server/modules/seo/output/index.ts";

import { SwaggerFrame } from "./swagger-frame";

/** @aiUsage Resolve the declared Swagger route in the URL locale. */
export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: Locale }>;
}): Promise<Metadata> {
  const { locale } = await params;
  return buildDeclaredPageMetadata({ seo: createApplicationSeoPageService(), readCodePageFacts, pathname: API_SWAGGER_PATH, locale });
}

/** @aiUsage Translate the shell on the server; pass only display labels into the iframe controller. */
export default async function SwaggerPage({
  params,
}: {
  params: Promise<{ locale: Locale }>;
}) {
  const { locale } = await params;
  const t = await getMessages({ locale, module: publicSiteSwaggerMessages });

  return (
    <PublicPageLayout
      eyebrow="Swagger UI"
      title={t.title()}
      description={t.description()}
      actions={
        <>
          <Link href={API_DOCS_PATH} className={buttonVariants({ variant: "outline" })}>
            {t.reference()}
            <ArrowRight data-icon="inline-end" />
          </Link>
          <a href={API_OPENAPI_SPEC_PATH} download="openapi.json" className={buttonVariants({ variant: "outline" })}>
            <Download data-icon="inline-start" />
            {t.download()}
          </a>
        </>
      }
    >
      <Alert>
        <ShieldCheck aria-hidden="true" />
        <AlertTitle>{t.requestTitle()}</AlertTitle>
        <AlertDescription className="flex flex-col gap-2">
          <p>{t.requestBody()}</p>
          <p>{t.credentialsBody()}</p>
          <Link href={API_AUTH_DOCS_PATH} className="w-fit underline underline-offset-4">
            {t.authentication()}
          </Link>
        </AlertDescription>
      </Alert>

      <section aria-labelledby="swagger-browser-title" className="flex min-w-0 flex-col gap-4">
        <div className="flex flex-col gap-2">
          <h2 id="swagger-browser-title" className="text-xl font-semibold tracking-tight">{t.browserTitle()}</h2>
          <p className="max-w-2xl text-sm text-muted-foreground">{t.browserBody()}</p>
        </div>
        <SwaggerFrame labels={{
          open: t.frame.open(),
          close: t.frame.close(),
          idle: t.frame.idle(),
          loading: t.frame.loading(),
          ready: t.frame.ready(),
          failed: t.frame.failed(),
          failureBody: t.frame.failureBody(),
          retry: t.frame.retry(),
          title: t.frame.title(),
        }} />
      </section>

      <p className="text-sm text-muted-foreground">{t.fallback()}</p>
    </PublicPageLayout>
  );
}
