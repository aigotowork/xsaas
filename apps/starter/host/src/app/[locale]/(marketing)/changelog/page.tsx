
import { publicSiteChangelogMessages } from "@xsaas/app/generated/i18n/messages.ts";
import { createApplicationSeoPageService } from "@xsaas/saas-server/composition/seo/index.ts";
import { readCodePageFacts } from "@xsaas/saas-server/modules/content/index.ts";
import { ContinueIcon as ArrowRight } from "@xsaas/ui/assets/families/icons/navigation.ts";
import { UpdatesIcon as Rss } from "@xsaas/ui/assets/families/icons/subjects.ts";
import { contentConfig } from "@xsaas/app/config/content-sources.ts";
import { UpdateTimeline } from "@xsaas/app/host/src/app/[locale]/(marketing)/changelog/_components/update-timeline.tsx";
import { Alert, AlertDescription, AlertTitle } from "@xsaas/ui/components/feedback/alert.tsx";
import { buttonVariants } from "@xsaas/ui/components/actions/button.tsx";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@xsaas/ui/components/data-display/card.tsx";
import type { Locale } from "@xsaas/app/config/i18n/config.ts";
import { Link } from "@xsaas/saas-vinext/i18n/navigation.ts";
import { getMessages } from "@xsaas/i18n/translator.ts";
import { PublicPageLayout } from "@xsaas/app/host/src/app/[locale]/(marketing)/_layouts/public-page.layout.tsx";
import { BLOG_FEED_LIMIT, getBlogFeedPath } from "@xsaas/saas-server/modules/public-site/index.ts";
import { buildDeclaredPageMetadata } from "@xsaas/saas-server/modules/seo/output/index.ts";

export default async function ChangelogPage({ params }: ChangelogPageProps) {
  const { locale } = await params;
  const t = await getMessages({ locale, module: publicSiteChangelogMessages });
  const blogEnabled = contentConfig.collections.blog.enabled;

  return (
    <PublicPageLayout
      eyebrow={t.eyebrow()}
      title={t.title()}
      description={t.description()}
      actions={
        <Link href="/docs" className={buttonVariants({ variant: "outline" })}>
          {t.docsLink()}
          <ArrowRight aria-hidden data-icon="inline-end" />
        </Link>
      }
    >
      <div className="grid items-start gap-12 lg:grid-cols-[minmax(0,1fr)_18rem] lg:gap-16">
        <UpdateTimeline locale={locale} />
        <aside aria-labelledby="updates-subscribe-title">
          <Card>
            <CardHeader>
              <Rss aria-hidden className="size-6 text-edge" strokeWidth={1.5} />
              <CardTitle><h2 id="updates-subscribe-title">{t.subscribe.title()}</h2></CardTitle>
              <CardDescription><p className="leading-7">{t.subscribe.description( { limit: BLOG_FEED_LIMIT })}</p></CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col gap-3">
              {blogEnabled ? (
                <>
                  <a href={getBlogFeedPath(locale)} className={buttonVariants({ variant: "default", className: "w-full" })}>
                    <Rss aria-hidden data-icon="inline-start" />
                    {t.subscribe.feedLink()}
                  </a>
                  <p className="text-xs leading-6 text-muted-foreground">{t.subscribe.instructions()}</p>
                </>
              ) : (
                <Alert role="note">
                  <AlertTitle>{t.subscribe.disabledTitle()}</AlertTitle>
                  <AlertDescription>{t.subscribe.disabledDescription()}</AlertDescription>
                </Alert>
              )}
            </CardContent>
            {blogEnabled && (
              <CardFooter>
                <Link href="/blog" className={buttonVariants({ variant: "outline", className: "w-full" })}>
                  {t.subscribe.blogLink()}
                  <ArrowRight aria-hidden data-icon="inline-end" />
                </Link>
              </CardFooter>
            )}
          </Card>
        </aside>
      </div>
    </PublicPageLayout>
  );
}

export async function generateMetadata({ params }: ChangelogPageProps) {
  const { locale } = await params;
  const metadata = await buildDeclaredPageMetadata({ seo: createApplicationSeoPageService(), readCodePageFacts, pathname: "/changelog", locale });
  if (!contentConfig.collections.blog.enabled) {
    return metadata;
  }
  return {
    ...metadata,
    alternates: {
      ...metadata.alternates,
      types: { ...metadata.alternates?.types, "application/rss+xml": getBlogFeedPath(locale) },
    },
  };
}

interface ChangelogPageProps {
  params: Promise<{ locale: Locale }>;
}
