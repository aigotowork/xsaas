
import { clientDocsMcpMessages } from "@xsaas/app/generated/i18n/messages.ts";
import { createApplicationSeoPageService } from "@xsaas/saas-server/composition/seo/index.ts";
import { readCodePageFacts } from "@xsaas/saas-server/modules/content/index.ts";
import type { Metadata } from "next";
import { getMessages } from "@xsaas/i18n/translator.ts";

import { DocsProsePage } from "@xsaas/app/host/src/app/[locale]/(marketing)/docs/_components/docs-prose-section.tsx";
import { ConnectAgentGuide } from "@xsaas/saas-client/features/shared/agent-connection/connect-agent-guide.tsx";
import { API_AUTH_DOCS_PATH, API_DOCS_PATH, MCP_DOCS_PATH } from "@xsaas/app/config/constants.ts";
import { type Locale } from "@xsaas/app/config/i18n/config.ts";
import { buildDeclaredPageMetadata } from "@xsaas/saas-server/modules/seo/output/index.ts";
import { DocsCrossLinks } from "../_components/docs-cross-links";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: Locale }>;
}): Promise<Metadata> {
  const { locale } = await params;
  return buildDeclaredPageMetadata({ seo: createApplicationSeoPageService(), readCodePageFacts, pathname: MCP_DOCS_PATH, locale });
}

export default async function McpDocsPage({
  params,
}: {
  params: Promise<{ locale: Locale }>;
}) {
  const { locale } = await params;
  const t = await getMessages({ locale, module: clientDocsMcpMessages });

  return (
    <DocsProsePage
      locale={locale}
      pathname={MCP_DOCS_PATH}
      title={t.title()}
      description={t.description()}
      headerAside={
        <DocsCrossLinks
          links={[
            { href: API_DOCS_PATH, label: t.apiReferenceLink() },
            { href: API_AUTH_DOCS_PATH, label: t.authLink() },
          ]}
        />
      }
      sections={[
        { id: "oauth", title: t.oauthTitle(), body: t.oauthBody() },
        { id: "api-keys", title: t.apiKeyTitle(), body: t.apiKeyBody() },
        { id: "clients", title: t.clientsTitle(), children: <ConnectAgentGuide /> },
        { id: "tools", title: t.toolsTitle(), body: t.toolsBody() },
      ]}
    />
  );
}
