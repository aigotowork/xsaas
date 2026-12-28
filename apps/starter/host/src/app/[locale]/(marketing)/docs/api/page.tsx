import { clientDocsApiReferenceMessages, clientDocsApiReferencemetaMessages } from "@xsaas/app/generated/i18n/messages.ts";
import { createApplicationSeoPageService } from "@xsaas/saas-server/composition/seo/index.ts";
import { readCodePageFacts } from "@xsaas/saas-server/modules/content/index.ts";
import type { Metadata } from "next";
import { NuqsAdapter } from "nuqs/adapters/next/app";
import { getMessages } from "@xsaas/i18n/translator.ts";


import { CopyToClipboardButton } from "@xsaas/saas-client/components/copy-to-clipboard-button.tsx";
import { API_AUTH_DOCS_PATH, API_DOCS_PATH, API_ERRORS_DOCS_PATH, API_OPENAPI_SPEC_PATH, API_SWAGGER_PATH, MCP_DOCS_PATH, MCP_PATH, OAUTH_AUTHORIZE_PATH, OAUTH_TOKEN_PATH } from "@xsaas/app/config/constants.ts";
import { type Locale } from "@xsaas/app/config/i18n/config.ts";
import { PROBLEM_JSON_CONTENT_TYPE } from "@xsaas/saas-server/runtime/operation/errors.ts";
import { JSON_CONTENT_TYPE } from "@xsaas/saas-server/runtime/operation/openapi-walk.ts";
import { getApiReferenceIndex } from "@xsaas/saas-server/runtime/operation/reference.ts";
import { apiOperationPathname } from "@xsaas/saas-server/runtime/operation/reference-paths.ts";
import { markdownAlternateFor } from "@xsaas/saas-server/modules/content/representations/index.ts";
import { buildDeclaredPageMetadata } from "@xsaas/saas-server/modules/seo/output/index.ts";
import { buildDocsCollectionGraph, JsonLd } from "@xsaas/saas-server/modules/seo/index.ts";
import { RATE_LIMITS, rateLimitDocsValues } from "@xsaas/saas-cloudflare/runtime/with-rate-limit.ts";

import { EMPTY_STATE_ATTRIBUTES } from "./_components/api-reference-dom";
import { ApiReferenceFilter } from "./_components/api-reference-filter";
import { ApiReferenceIndex } from "./_components/api-reference-index";
import { DocsCrossLinks } from "../_components/docs-cross-links";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: Locale }>;
}): Promise<Metadata> {
  const { locale } = await params;
  return buildDeclaredPageMetadata({ seo: createApplicationSeoPageService(), readCodePageFacts, pathname: API_DOCS_PATH, locale });
}

export default async function ApiReferencePage({
  params,
}: {
  params: Promise<{ locale: Locale }>;
}) {
  const { locale } = await params;
  const t = await getMessages({ locale, module: clientDocsApiReferenceMessages });
  const tMeta = await getMessages({ locale, module: clientDocsApiReferencemetaMessages });
  // Same resolver the `Link` header and the metadata alternate use, so the link never points at a
  // `.md` URL the Worker would not serve.
  const markdownAlternate = markdownAlternateFor({ pathname: API_DOCS_PATH, locale });
  const view = await getApiReferenceIndex();

  const graph = await buildDocsCollectionGraph({
    locale,
    pathname: API_DOCS_PATH,
    name: tMeta.title(),
    description: tMeta.description(),
    items: view.groups.flatMap((group) =>
      group.operations.map((operation) => ({
        pathname: apiOperationPathname(operation.operationId), name: operation.summary,
      })),
    ),
  });

  return (
    <NuqsAdapter>
      <JsonLd graph={graph} />
      <div className="mx-auto max-w-5xl px-4 py-8 lg:px-8">
        <header className="mb-8 space-y-4">
          <h1 className="text-3xl font-semibold tracking-tight">{t.title()}</h1>
          <p className="max-w-2xl text-muted-foreground">{t.description()}</p>
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex min-w-0 items-center gap-2 rounded-full border border-border/70 bg-muted/30 py-1 pl-3 pr-1">
              <span className="text-[11px] uppercase tracking-[0.16em] text-muted-foreground">
                {t.baseUrlLabel()}
              </span>
              <code className="min-w-0 truncate font-mono text-xs text-foreground">
                {view.baseUrl}
              </code>
              <CopyToClipboardButton
                value={view.baseUrl}
                label={t.copyBaseUrl()}
                className="h-6 px-1.5"
              />
            </div>

            <code className="rounded-full border border-border/70 bg-muted/30 px-3 py-1 font-mono text-xs text-muted-foreground">
              v{view.version}
            </code>
          </div>

          <DocsCrossLinks
            links={[
              ...(markdownAlternate
                ? [{ href: markdownAlternate.path, label: t.markdownLink(), isLocalized: false }]
                : []),
              { href: API_OPENAPI_SPEC_PATH, label: t.specLink(), isLocalized: false },
              { href: API_SWAGGER_PATH, label: t.playgroundLink() },
              { href: API_AUTH_DOCS_PATH, label: t.authLink() },
              { href: API_ERRORS_DOCS_PATH, label: t.errorsLink() },
              { href: MCP_DOCS_PATH, label: t.mcpLink() },
            ]}
          />
          <details className="rounded-lg border px-4 py-3 text-sm">
            <summary className="cursor-pointer font-medium">{t.protocolDetails()}</summary>
            <div className="mt-3 space-y-3">
                <p className="max-w-2xl text-sm text-muted-foreground">
                  {t.agentGuidance( { mcpPath: MCP_PATH })}
                </p>
                <p className="max-w-2xl text-sm text-muted-foreground">
                  {t.oauthFlow( {
                    authorizationPath: OAUTH_AUTHORIZE_PATH,
                    tokenPath: OAUTH_TOKEN_PATH,
                  })}
                </p>
                <p className="max-w-2xl text-sm text-muted-foreground">
                  {t.wireFormat( {
                    jsonContentType: JSON_CONTENT_TYPE,
                    problemJsonContentType: PROBLEM_JSON_CONTENT_TYPE,
                  })}
                </p>
                <p className="max-w-2xl text-sm text-muted-foreground">
                  {t.rateLimit( rateLimitDocsValues(RATE_LIMITS.API_AUTHED))}
                </p>

            </div>
          </details>
        </header>

        <div className="mb-6">
          <ApiReferenceFilter methods={view.methods} total={view.operationCount} />
        </div>
        <ApiReferenceIndex view={view} />
        <p
          {...EMPTY_STATE_ATTRIBUTES}
          hidden
          className="rounded-xl border border-dashed px-5 py-8 text-center text-sm text-muted-foreground"
        >
          {t.noResults()}
        </p>
      </div>
    </NuqsAdapter>
  );
}
