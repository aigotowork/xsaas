
import { clientFeedbackMessages, clientGithubStarsMessages, footerMessages, publicSiteNavigationMessages } from "@xsaas/app/generated/i18n/messages.ts";
/** @aiPurpose Compose discoverable product, company and legal navigation with shared brand controls. */
import { Suspense } from "react";
import { GithubBrandMark as GithubIcon } from "@xsaas/ui/assets/families/identity/index.ts";

import { GithubStarsBadge, GithubStarsBadgeFallback } from "@xsaas/app/host/src/app/[locale]/_components/site-navigation/github-stars-badge.tsx";
import { LogoLockup } from "@xsaas/app/host/src/app/[locale]/_components/site-navigation/logo.tsx";
import LocaleSwitcher from "@xsaas/app/host/src/app/[locale]/_components/site-navigation/locale-switcher.tsx";
import ThemeSwitch from "@xsaas/app/host/src/app/[locale]/_components/site-navigation/theme-switch.tsx";
import { API_DOCS_PATH, API_SWAGGER_PATH, GITHUB_REPO_URL, SITE_NAME } from "@xsaas/app/config/constants.ts";
import type { Locale } from "@xsaas/app/config/i18n/config.ts";
import { Link } from "@xsaas/saas-vinext/i18n/navigation.ts";
import { getMessages } from "@xsaas/i18n/translator.ts";

/** @aiPurpose Expose the public site's next steps on every shared shell. @aiUsage Render with URL locale params; all groups use the existing localized navigation. */
export async function Footer({ params }: { params: Promise<{ locale: Locale }> }) {
  const { locale } = await params;
  const [t, tPublic, tGithub, tFeedback] = await Promise.all([
    getMessages({ locale, module: footerMessages }),
    getMessages({ locale, module: publicSiteNavigationMessages }),
    getMessages({ locale, module: clientGithubStarsMessages }),
    getMessages({ locale, module: clientFeedbackMessages }),
  ]);
  const groups = [
    {
      title: tPublic.product(),
      links: [
        { href: "/pricing", label: tPublic.pricing() },
        { href: "/integrations", label: tPublic.integrations() },
        { href: "/skills", label: tPublic.skills() },
        { href: "/changelog", label: tPublic.changelog() },
        { href: API_DOCS_PATH, label: tPublic.api() },
        { href: API_SWAGGER_PATH, label: tPublic.swagger() },
      ],
    },
    {
      title: t.company(),
      links: [
        { href: "/about", label: tPublic.about() },
        { href: "/contact", label: tPublic.contact() },
        { href: "/status", label: tPublic.status() },
        { href: "/feedback", label: tFeedback.title() },
      ],
    },
    {
      title: t.legal(),
      links: [
        { href: "/security", label: tPublic.security() },
        { href: "/privacy", label: t.privacyPolicy() },
        { href: "/terms", label: t.termsOfService() },
      ],
    },
  ];

  return (
    <footer className="border-t bg-muted/30">
      <div className="container mx-auto flex flex-col gap-10 px-4 py-12 md:px-6 lg:px-8">
        <div className="grid gap-10 lg:grid-cols-5">
          <div className="flex flex-col items-start gap-5 lg:col-span-2">
            <Link href="/" prefetch={false} aria-label={`${t.home()}: ${SITE_NAME}`} className="text-foreground">
              <LogoLockup />
            </Link>
            <p className="max-w-sm text-sm leading-relaxed text-muted-foreground">{tPublic.description()}</p>
            {GITHUB_REPO_URL && (
              <a href={GITHUB_REPO_URL} target="_blank" rel="noopener noreferrer" aria-label={t.social() + ": " + tGithub.github()} className="inline-flex items-center gap-2 text-sm text-muted-foreground transition-colors hover:text-foreground">
                <GithubIcon className="size-4" />
                {tGithub.github()}
              </a>
            )}
          </div>
          {groups.map((group) => (
            <nav key={group.title} aria-label={group.title} className="flex flex-col gap-4">
              <h2 className="text-sm font-semibold">{group.title}</h2>
              <ul className="flex flex-col gap-3">
                {group.links.map((link) => (
                  <li key={link.href}>
                    <Link href={link.href} className="text-sm text-muted-foreground transition-colors hover:text-foreground">{link.label}</Link>
                  </li>
                ))}
              </ul>
            </nav>
          ))}
        </div>
        <div className="flex flex-col gap-5 border-t pt-6 md:flex-row md:items-center md:justify-between">
          <p className="text-sm text-muted-foreground">© {new Date().getFullYear()} {SITE_NAME}. {t.allRightsReserved()}</p>
          <div className="flex flex-wrap items-center gap-4">
            {GITHUB_REPO_URL && (
              <Suspense fallback={<GithubStarsBadgeFallback size="sm" />}>
                <GithubStarsBadge size="sm" locale={locale} />
              </Suspense>
            )}
            <LocaleSwitcher />
            <ThemeSwitch />
          </div>
        </div>
      </div>
    </footer>
  );
}
