
import { clientDocsPageMessages, clientPaginationMessages, clientDocsNavigationMessages, clientDocsmetaMessages, clientErrorsMessages } from "@xsaas/app/generated/i18n/messages.ts";


import { createApplicationDocsReader } from "@xsaas/saas-server/composition/content/index.ts";
import { createApplicationSeoPageService } from "@xsaas/saas-server/composition/seo/index.ts";
import { readCodePageFacts } from "@xsaas/saas-server/modules/content/index.ts";
import type { Metadata } from "next";
import { cache } from "react";
import { notFound } from "next/navigation";
import { getMessages } from "@xsaas/i18n/translator.ts";
import type { Locale } from "@xsaas/app/config/i18n/config.ts";
import { Link, permanentRedirect, redirect } from "@xsaas/saas-vinext/i18n/navigation.ts";
import { INDEXED_DOCS_ROUTES } from "@xsaas/app/config/constants/public-site/docs-routes.ts";
import { CopyDocsMarkdownButton } from "../_components/copy-docs-markdown-button";
import { DocsLinkCard, DocsLinkCardGrid } from "../_components/docs-link-card";
import { DocsOnThisPageNav } from "../_components/docs-on-this-page-nav";

import type { DocsNavigationNode } from "@xsaas/saas-server/modules/content/docs/index.ts";
import { ContentBody } from "@xsaas/saas-server/modules/content/rendering/index.ts";
import { buildTableOfContentsTree } from "@xsaas/saas-server/modules/cms/rendering/index.ts";
import { localizedPagePathname, buildAbsoluteMarkdownPageUrl } from "@xsaas/saas-server/modules/content/representations/index.ts";
import { buildPageMetadata, buildDeclaredPageMetadata } from "@xsaas/saas-server/modules/seo/output/index.ts";

import { buildDocsArticleGraph, buildDocsCollectionGraph, JsonLd } from "@xsaas/saas-server/modules/seo/index.ts";



interface DocsPageProps {
  params: Promise<{ locale: Locale; slug?: string[] }>;
}

const readPage = cache(async (pathname: string, locale: Locale) => createApplicationDocsReader().resolveRoute({ pathname, locale }));

export async function generateMetadata({ params }: DocsPageProps): Promise<Metadata> {
  const { locale, slug } = await params;
  const pathname = docsPathname(slug);
  const result = await readPage(pathname, locale);
  if (result.kind === "page") {
    const seo = await createApplicationSeoPageService().resolveContentPageSeo({ page: result.value.facts, group: result.value.group });
    return buildPageMetadata({ seo });
  }
  if (result.kind === "root") {
    return buildDeclaredPageMetadata({ seo: createApplicationSeoPageService(), readCodePageFacts, pathname, locale });
  }
  const t = await getMessages({ locale, module: clientDocsmetaMessages });
  return { title: t.title(), description: t.description(), robots: { index: false, follow: true } };
}

export default async function DocsPage({ params }: DocsPageProps) {
  const { locale, slug } = await params;
  const pathname = docsPathname(slug);
  const [t, tPagination, result] = await Promise.all([
    getMessages({ locale, module: clientDocsPageMessages }),
    getMessages({ locale, module: clientPaginationMessages }),
    readPage(pathname, locale),
  ]);
  if (result.kind === "redirect") {
    if (result.status === 301 || result.status === 308) {
      permanentRedirect({ href: result.pathname, locale });
    }
    redirect({ href: result.pathname, locale });
  }
  if (result.kind === "not-found") {
    notFound();
  }
  if (result.kind === "failure") {
    throw new Error("Docs source unavailable");
  }
  if (result.kind === "root") {
    const tNavigation = await getMessages({ locale, module: clientDocsNavigationMessages });
    const tMeta = await getMessages({ locale, module: clientDocsmetaMessages });
    const children: DocsNavigationNode[] = [
      ...result.navigation.nodes.filter((node) => node.resolvedPath),
      ...INDEXED_DOCS_ROUTES.map((route) => ({
        id: route.id, title: tNavigation.format(route.labelKey as Parameters<typeof tNavigation.format>[0]), resolvedPath: route.pathname,
        nodeType: "page" as const, children: [],
      })),
    ];
    return (
      <div className="px-4 py-10 lg:px-8">
        <article className="min-w-0">
          <header className="mb-8 border-b pb-6">
            <h1 className="mt-3 text-4xl font-semibold tracking-tight">{tNavigation.heading()}</h1>
            <p className="mt-4 max-w-2xl text-lg text-muted-foreground">{tMeta.description()}</p>
          </header>
          {result.navigation.state === "unavailable" ? <DocsNavigationUnavailable locale={locale} /> : null}
          <DocsPageCards nodes={children} iconBodyByKey={result.navigation.iconBodyByKey} />
        </article>
      </div>
    );
  }
  const { value, node, breadcrumbs, previous, next, navigation } = result;
  const route = value.facts.route;
  const contentLocale = route.state === "served" ? route.contentLocale : locale;
  const seo = await createApplicationSeoPageService().resolveContentPageSeo({ page: value.facts, group: value.group });
  const title = seo.title;
  const description = seo.description ?? t.sectionFallbackDescription();
  const canonicalPathname = route.state === "served" && route.rendition === "fallback" ? route.fallbackTarget.pathname : pathname;
  const trail = breadcrumbs.map((crumb) => ({ pathname: crumb.resolvedPath ?? "/docs", name: crumb.title }));
  const markdownAvailable = value.discovery.markdown === "complete" && value.markdown !== undefined;
  const markdownUrl = markdownAvailable ? buildAbsoluteMarkdownPageUrl({ pathname: localizedPagePathname({ pathname, locale: contentLocale }) }) : undefined;
  const isGroup = value.facts.kind === "docs-group";
  const children = node.children.filter((child) => child.resolvedPath);
  const graph = isGroup
    ? await buildDocsCollectionGraph({ locale: contentLocale, pathname: canonicalPathname, name: title, description, trail,
      items: children.map((child) => ({ pathname: child.resolvedPath!, name: child.title, description: child.description })) })
    : await buildDocsArticleGraph({ locale: contentLocale, pathname: canonicalPathname, name: title, description, trail,
      sections: value.headings.map((heading) => heading.text), markdownUrl });

  return (
    <>
      <JsonLd graph={graph} />
      <div className="px-4 py-10 lg:px-8">
        <div className="grid gap-10 xl:grid-cols-[minmax(0,1fr)_260px]">
          <article className="min-w-0">
            <nav className="mb-6 flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
              <Link href="/docs">{t.docs()}</Link>
              {breadcrumbs.map((crumb) => (
                <div key={crumb.id} className="flex items-center gap-2">
                  <span>/</span>
                  {crumb.resolvedPath ? <Link href={crumb.resolvedPath}>{crumb.title}</Link> : <span>{crumb.title}</span>}
                </div>
              ))}
              <span>/</span><span className="text-foreground">{title}</span>
            </nav>
            <header className="mb-10 border-b pb-8">
              <div className="mt-3 flex flex-wrap items-start justify-between gap-x-4 gap-y-3">
                <h1 className="min-w-0 max-w-full text-4xl font-semibold tracking-tight">{title}</h1>
                {markdownAvailable && markdownUrl ? (
                  <CopyDocsMarkdownButton markdown={value.markdown!} rawMarkdownUrl={markdownUrl}
                    downloadUrl={buildAbsoluteMarkdownPageUrl({ pathname: localizedPagePathname({ pathname, locale: contentLocale }), download: true })} />
                ) : null}
              </div>
              {isGroup ? <p className="mt-4 max-w-2xl text-lg text-muted-foreground">{description}</p> : null}
            </header>
            <div lang={contentLocale} className="prose prose-neutral max-w-none dark:prose-invert">
              <ContentBody body={value.body} />
            </div>
            {isGroup ? <DocsPageCards nodes={children} iconBodyByKey={navigation.iconBodyByKey} /> : null}
            {(previous || next) ? (
              <div className="mt-12 grid gap-4 pt-8 md:grid-cols-2">
                {previous ? <DocsLinkCard href={previous.resolvedPath!} title={previous.title} description={previous.description}
                  label={tPagination.previous()} /> : <div />}
                {next ? <DocsLinkCard href={next.resolvedPath!} title={next.title} description={next.description}
                  label={tPagination.next()} className="text-right md:col-start-2" rowClassName="flex-row-reverse" /> : null}
              </div>
            ) : null}
          </article>
          {value.headings.length > 0 ? (
            <aside className="hidden xl:block">
              <div className="sticky top-10 max-h-[calc(100vh-5rem)]">
                <p className="text-xs font-semibold uppercase tracking-[0.2em] text-muted-foreground">{t.onThisPage()}</p>
                <DocsOnThisPageNav nodes={buildTableOfContentsTree([...value.headings])} locale={locale} />
              </div>
            </aside>
          ) : null}
        </div>
      </div>
    </>
  );
}

function DocsPageCards({ nodes, iconBodyByKey }: {
  nodes: DocsNavigationNode[];
  iconBodyByKey: import("@xsaas/saas-server/modules/cms/model/index.ts").CmsIconBodyByKey;
}) {
  return (
    <DocsLinkCardGrid count={nodes.length}>
      {nodes.map((node) => (
        <DocsLinkCard key={node.id} href={node.resolvedPath!} title={node.title} description={node.description}
          iconBody={node.icon ? iconBodyByKey[node.icon] ?? null : null} nodeType={node.nodeType} iconColor={node.iconColor ?? null} />
      ))}
    </DocsLinkCardGrid>
  );
}

async function DocsNavigationUnavailable({ locale }: { locale: Locale }) {
  const t = await getMessages({ locale, module: clientErrorsMessages });
  return <p role="status" className="mb-6 text-sm text-muted-foreground">{t.pageErrorTitle()}</p>;
}

function docsPathname(slug?: string[]): string {
  return slug?.length ? `/docs/${slug.join("/")}` : "/docs";
}
