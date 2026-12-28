
import { publicSiteIntegrationsMessages } from "@xsaas/app/generated/i18n/messages.ts";
import { createApplicationSeoPageService } from "@xsaas/saas-server/composition/seo/index.ts";
import { readCodePageFacts } from "@xsaas/saas-server/modules/content/index.ts";
/** @aiPurpose Connect real agent clients, REST consumers, and public workspace skills. */
import type { Metadata } from "next";
import { ContinueIcon as ArrowRight } from "@xsaas/ui/assets/families/icons/navigation.ts";
import { DocumentationIcon as BookOpen } from "@xsaas/ui/assets/families/icons/subjects.ts";

import { ConnectAgentGuide } from "@xsaas/saas-client/features/shared/agent-connection/connect-agent-guide.tsx";
import { AgentCodeBlock } from "@xsaas/app/host/src/app/[locale]/(marketing)/_components/agent-code-block.tsx";
import { buttonVariants } from "@xsaas/ui/components/actions/button.tsx";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@xsaas/ui/components/data-display/card.tsx";
import { API_AUTH_DOCS_PATH, API_DOCS_PATH, API_OPENAPI_SPEC_PATH, API_V1_BASE_PATH, MCP_DOCS_PATH, SITE_URL } from "@xsaas/app/config/constants.ts";
import { getMcpEndpointUrl } from "@xsaas/app/config/constants/agent-clients.ts";
import type { Locale } from "@xsaas/app/config/i18n/config.ts";
import { Link } from "@xsaas/saas-vinext/i18n/navigation.ts";
import { getMessages } from "@xsaas/i18n/translator.ts";
import { PublicPageLayout } from "@xsaas/app/host/src/app/[locale]/(marketing)/_layouts/public-page.layout.tsx";
import { getPublicSkillDownloadUrl, PUBLIC_SKILLS } from "@xsaas/saas-server/modules/public-site/index.ts";
import { buildDeclaredPageMetadata } from "@xsaas/saas-server/modules/seo/output/index.ts";

/** @aiPurpose Describe the route for SEO. @aiUsage Resolve the shared public route declaration. */
export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: Locale }>;
}): Promise<Metadata> {
  const { locale } = await params;
  return buildDeclaredPageMetadata({ seo: createApplicationSeoPageService(), readCodePageFacts, pathname: "/integrations", locale });
}

/** @aiPurpose Connect supported integration paths. @aiUsage Reuse canonical client setup and render static explanations in RSC. */
export default async function IntegrationsPage({ params }: { params: Promise<{ locale: Locale }> }) {
  const { locale } = await params;
  const t = await getMessages({ locale, module: publicSiteIntegrationsMessages });
  const connections = [
    {
      id: "mcp",
      title: t.mcpTitle(),
      description: t.mcpDescription(),
      endpoint: getMcpEndpointUrl(),
      endpointLabel: t.mcpEndpoint(),
      href: MCP_DOCS_PATH,
      linkLabel: t.mcpLink(),
    },
    {
      id: "rest",
      title: t.restTitle(),
      description: t.restDescription(),
      endpoint: `${SITE_URL}${API_V1_BASE_PATH}`,
      endpointLabel: t.restEndpoint(),
      href: API_DOCS_PATH,
      linkLabel: t.restLink(),
    },
    {
      id: "skills",
      title: t.skillsTitle(),
      description: t.skillsDescription(),
      endpoint: getPublicSkillDownloadUrl(PUBLIC_SKILLS[0]),
      endpointLabel: t.skillDownload(),
      href: "/skills",
      linkLabel: t.skillsLink(),
    },
  ];

  return (
    <PublicPageLayout
      eyebrow={t.eyebrow()}
      title={t.title()}
      description={t.description()}
      actions={
        <Link href={API_DOCS_PATH} className={buttonVariants({ variant: "outline" })}>
          <BookOpen aria-hidden="true" />
          {t.restLink()}
        </Link>
      }
    >
      <div className="grid min-w-0 gap-5 md:grid-cols-3">
        {connections.map((connection) => (
          <Card key={connection.id} className="flex min-w-0 flex-col">
            <CardHeader>
              <CardTitle>
                <h2>{connection.title}</h2>
              </CardTitle>
              <CardDescription>{connection.description}</CardDescription>
            </CardHeader>
            <CardContent className="min-w-0 flex-1">
              <AgentCodeBlock
                value={connection.endpoint}
                label={connection.endpointLabel}
                copyLabel={t.copyEndpoint()}
              />
            </CardContent>
            <CardFooter>
              <Link href={connection.href} className={buttonVariants({ variant: "ghost" })}>
                {connection.linkLabel}
                <ArrowRight aria-hidden="true" />
              </Link>
            </CardFooter>
          </Card>
        ))}
      </div>

      <section className="flex flex-col gap-5" aria-labelledby="integration-steps">
        <h2 id="integration-steps" className="text-2xl font-semibold tracking-tight">
          {t.stepsTitle()}
        </h2>
        <ol className="grid list-decimal gap-5 pl-5 text-sm leading-relaxed md:grid-cols-3 md:gap-10">
          <li>
            <h3 className="font-semibold">{t.grantTitle()}</h3>
            <p className="mt-2 text-muted-foreground">{t.grantBody()}</p>
          </li>
          <li>
            <h3 className="font-semibold">{t.connectTitle()}</h3>
            <p className="mt-2 text-muted-foreground">{t.connectBody()}</p>
          </li>
          <li>
            <h3 className="font-semibold">{t.inspectTitle()}</h3>
            <p className="mt-2 text-muted-foreground">{t.inspectBody()}</p>
          </li>
        </ol>
        <p className="text-sm leading-relaxed text-muted-foreground">
          {t.permissionNote()}{" "}
          <Link href={API_AUTH_DOCS_PATH} className="text-foreground underline underline-offset-4">
            {t.authLink()}
          </Link>
        </p>
      </section>

      <section className="flex min-w-0 flex-col gap-5 border-t pt-8" aria-labelledby="agent-clients">
        <div className="flex flex-col gap-2">
          <h2 id="agent-clients" className="text-2xl font-semibold tracking-tight">
            {t.clientsTitle()}
          </h2>
          <p className="max-w-3xl text-sm leading-relaxed text-muted-foreground">{t.clientsBody()}</p>
        </div>
        <ConnectAgentGuide />
      </section>

      <section className="flex flex-col gap-3 rounded-lg border p-5" aria-labelledby="integration-contract">
        <h2 id="integration-contract" className="text-lg font-semibold">{t.contractTitle()}</h2>
        <p className="text-sm leading-relaxed text-muted-foreground">{t.contractBody()}</p>
        <div className="flex flex-wrap gap-4 text-sm">
          <a href={API_OPENAPI_SPEC_PATH} className="underline underline-offset-4">{t.openApiLink()}</a>
          <Link href="/skills" className="underline underline-offset-4">{t.skillsLink()}</Link>
        </div>
      </section>
    </PublicPageLayout>
  );
}
