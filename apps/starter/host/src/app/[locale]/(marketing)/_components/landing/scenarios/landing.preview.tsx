/** @aiPurpose Compose production landing sections and language comparisons within the shared Storybook theme. */
import { Suspense } from "react";
import { AppIntlProvider as IntlProvider } from "@xsaas/i18n/provider.tsx";
import { Hero } from "../hero";
import { Features } from "../features";
import { Stack } from "../stack";
import { CallToAction } from "../cta";
import { FAQ } from "../faq";
import { type Locale } from "@xsaas/app/config/i18n/config.ts";
import { landingCatalogs, landingEnvironments } from "./landing.fixture.ts";

export function LandingPreview({ locale }: { locale: Locale }) {
  return (
    <main>
      <Suspense>
        <Hero locale={locale} />
        <Stack locale={locale} />
        <Features locale={locale} />
        <CallToAction />
        <FAQ locale={locale} />
      </Suspense>
    </main>
  );
}

/**
 * @aiPurpose Compare each language once per themed document without duplicate FAQ landmarks.
 * @aiUsage Pass the shared Storybook theme; the preview document owns all semantic theme tokens.
 */
export function LandingStateGallery({ theme }: { theme: "light" | "dark" }) {
  return (
    <div className="grid gap-6 p-6 xl:grid-cols-2">
      {landingEnvironments.map((environment) => (
        <section key={environment.id} className="bg-background text-foreground" aria-label={environment.id} lang={environment.locale}>
          <h2 className="bg-background p-4 text-lg font-semibold text-foreground">{environment.id}-{theme}</h2>
          <IntlProvider locale={environment.locale} messages={landingCatalogs[environment.locale]}>
            <Suspense>
              <FAQ locale={environment.locale} />
              <CallToAction />
            </Suspense>
          </IntlProvider>
        </section>
      ))}
    </div>
  );
}
