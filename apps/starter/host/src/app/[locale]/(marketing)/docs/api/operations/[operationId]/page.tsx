import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { createApplicationSeoPageService } from "@xsaas/saas-server/composition/seo/index.ts";
import { API_DOCS_PATH, API_ERRORS_DOCS_PATH, API_OPENAPI_SPEC_PATH } from "@xsaas/app/config/constants.ts";
import type { Locale } from "@xsaas/app/config/i18n/config.ts";
import { clientDocsApiReferenceMessages } from "@xsaas/app/generated/i18n/messages.ts";
import { getMessages } from "@xsaas/i18n/translator.ts";
import { getApiReferenceView } from "@xsaas/saas-server/runtime/operation/reference.ts";
import { apiOperationPathname } from "@xsaas/saas-server/runtime/operation/reference-paths.ts";
import { readCodePageFacts } from "@xsaas/saas-server/modules/content/index.ts";
import { markdownAlternateFor } from "@xsaas/saas-server/modules/content/representations/index.ts";
import { buildDocsArticleGraph, JsonLd } from "@xsaas/saas-server/modules/seo/index.ts";
import { buildPageMetadata } from "@xsaas/saas-server/modules/seo/output/index.ts";

import { DocsCrossLinks } from "../../../_components/docs-cross-links";
import { ApiOperation, buildApiOperationLabels } from "../../_components/api-operation";

export async function generateMetadata({ params }: OperationPageProps): Promise<Metadata> {
  const { locale, operationId } = await params;
  const pathname = apiOperationPathname(operationId);
  const facts = await readCodePageFacts({ pathname, locale });
  if (!facts) {
    notFound();
  }
  return buildPageMetadata({ seo: await createApplicationSeoPageService().resolveContentPageSeo(facts) });
}

export default async function ApiOperationPage({ params }: OperationPageProps) {
  const { locale, operationId } = await params;
  const view = await getApiReferenceView();
  const operation = view.groups.flatMap((group) => group.operations).find((item) => item.operationId === operationId);
  if (!operation) {
    notFound();
  }
  const t = await getMessages({ locale, module: clientDocsApiReferenceMessages });
  const pathname = apiOperationPathname(operationId);
  const markdown = markdownAlternateFor({ pathname, locale });
  const graph = await buildDocsArticleGraph({
    locale, pathname, name: operation.summary,
    description: operation.description || operation.summary,
    trail: [{ pathname: API_DOCS_PATH, name: t.title() }],
    ...(markdown && { markdownUrl: markdown.url }),
  });

  return (
    <div className="mx-auto max-w-5xl space-y-6 px-4 py-8 lg:px-8">
      <JsonLd graph={graph} />
      <DocsCrossLinks links={[
        { href: `${API_DOCS_PATH}#${operation.anchorId}`, label: t.backToDirectory() },
        ...(markdown ? [{ href: markdown.path, label: t.markdownLink(), isLocalized: false }] : []),
        { href: API_OPENAPI_SPEC_PATH, label: t.specLink(), isLocalized: false },
        { href: API_ERRORS_DOCS_PATH, label: t.errorsLink() },
      ]} />
      <ApiOperation operation={operation} labels={buildApiOperationLabels(t.format)} />
    </div>
  );
}

interface OperationPageProps {
  params: Promise<{ locale: Locale; operationId: string }>;
}
