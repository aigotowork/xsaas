
import { publicSiteSkillsMessages } from "@xsaas/app/generated/i18n/messages.ts";
import { createApplicationSeoPageService } from "@xsaas/saas-server/composition/seo/index.ts";
import { readCodePageFacts } from "@xsaas/saas-server/modules/content/index.ts";
/** @aiPurpose Explain, inspect, and download the versioned public workspace operations skill. */
import type { Metadata } from "next";
import { ContinueIcon as ArrowRight } from "@xsaas/ui/assets/families/icons/navigation.ts";
import { DownloadIcon as Download } from "@xsaas/ui/assets/families/icons/actions.ts";

import { AgentCodeBlock } from "@xsaas/app/host/src/app/[locale]/(marketing)/_components/agent-code-block.tsx";
import { Badge } from "@xsaas/ui/components/data-display/badge.tsx";
import { buttonVariants } from "@xsaas/ui/components/actions/button.tsx";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@xsaas/ui/components/data-display/card.tsx";
import { API_AUTH_DOCS_PATH, MCP_DOCS_PATH } from "@xsaas/app/config/constants.ts";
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
  return buildDeclaredPageMetadata({ seo: createApplicationSeoPageService(), readCodePageFacts, pathname: "/skills", locale });
}

/** @aiPurpose Present installable product skills. @aiUsage Render URL-locale copy and an inspectable download. */
export default async function SkillsPage({ params }: { params: Promise<{ locale: Locale }> }) {
  const { locale } = await params;
  const t = await getMessages({ locale, module: publicSiteSkillsMessages });
  const skill = PUBLIC_SKILLS[0];
  const downloadUrl = getPublicSkillDownloadUrl(skill);
  const installCommand = [
    `mkdir -p .agents/skills/${skill.name}`,
    `curl --fail --location '${downloadUrl}' --output .agents/skills/${skill.name}/SKILL.md`,
  ].join("\n");

  return (
    <PublicPageLayout
      eyebrow={t.eyebrow()}
      title={t.title()}
      description={t.description()}
      actions={
        <Link href="/integrations" className={buttonVariants({ variant: "outline" })}>
          {t.integrationsLink()}
          <ArrowRight aria-hidden="true" />
        </Link>
      }
    >
      <p className="max-w-3xl text-sm leading-relaxed text-muted-foreground">{t.formatNote()}</p>

      <div className="grid min-w-0 gap-8 lg:grid-cols-2">
        <Card className="min-w-0">
          <CardHeader>
            <div className="mb-3 flex flex-wrap items-center gap-2">
              <Badge variant="secondary">{t.version( { version: skill.version })}</Badge>
              <Badge variant="outline">{t.formatLabel()}</Badge>
            </div>
            <CardTitle>
              <h2>{t.workspaceTitle()}</h2>
            </CardTitle>
            <CardDescription>{t.workspaceDescription()}</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-6">
            <div className="flex flex-col gap-2">
              <h3 className="text-sm font-semibold">{t.permissionsTitle()}</h3>
              <p className="text-sm leading-relaxed text-muted-foreground">{t.readPermissions()}</p>
              <div className="flex flex-wrap gap-2">
                {skill.readScopes.map((scope) => (
                  <Badge key={scope} variant="outline">{scope}</Badge>
                ))}
              </div>
            </div>
            <div className="flex flex-col gap-2">
              <h3 className="text-sm font-semibold">{t.optionalPermissionTitle()}</h3>
              <Badge variant="outline" className="w-fit">{skill.optionalWriteScope}</Badge>
              <p className="text-sm leading-relaxed text-muted-foreground">{t.writePermission()}</p>
            </div>
            <p className="text-sm leading-relaxed text-muted-foreground">{t.accessNote()}</p>
          </CardContent>
          <CardFooter className="flex flex-wrap gap-3">
            <a href={downloadUrl} download="SKILL.md" className={buttonVariants()}>
              <Download aria-hidden="true" />
              {t.download()}
            </a>
            <Link href={API_AUTH_DOCS_PATH} className={buttonVariants({ variant: "ghost" })}>
              {t.authLink()}
            </Link>
          </CardFooter>
        </Card>

        <section className="flex min-w-0 flex-col gap-5" aria-labelledby="skill-installation">
          <h2 id="skill-installation" className="text-2xl font-semibold tracking-tight">
            {t.installTitle()}
          </h2>
          <ol className="flex list-decimal flex-col gap-4 pl-5 text-sm leading-relaxed text-muted-foreground marker:font-semibold marker:text-foreground">
            <li>
              {t.installConnect()}{" "}
              <Link href={MCP_DOCS_PATH} className="text-foreground underline underline-offset-4">
                {t.connectionGuide()}
              </Link>
            </li>
            <li>{t.installSave()}</li>
            <li>{t.installReview()}</li>
            <li>{t.installActivate( { skill: skill.name })}</li>
          </ol>
          <AgentCodeBlock value={installCommand} label={t.commandLabel()} copyLabel={t.copyCommand()} />
          <p className="text-xs leading-relaxed text-muted-foreground">{t.directoryNote()}</p>
        </section>
      </div>

      <AgentCodeBlock value={downloadUrl} label={t.urlLabel()} copyLabel={t.copyUrl()} />

      <details className="min-w-0 rounded-lg border p-5">
        <summary className="cursor-pointer font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
          {t.previewTitle()}
        </summary>
        <p className="mt-4 text-sm text-muted-foreground">{t.previewNote()}</p>
        <pre
          className="mt-4 max-h-128 overflow-auto rounded-md bg-muted/30 p-4 text-xs leading-relaxed"
          tabIndex={0}
          aria-label={t.previewTitle()}
        >
          <code>{skill.content}</code>
        </pre>
      </details>
    </PublicPageLayout>
  );
}
