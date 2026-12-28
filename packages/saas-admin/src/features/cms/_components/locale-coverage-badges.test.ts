import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, test } from "vitest";

import { ENABLED_LOCALES, LOCALE_LABELS, type Locale } from "@xsaas/app/config/i18n/config.ts";
import { getTranslator } from "@xsaas/i18n/translator.ts";
import { AppIntlProvider } from "@xsaas/i18n/provider.tsx";
import { loadCatalog } from "@xsaas/i18n/message-catalogs.ts";

import { LocaleCoverageBadges } from "./locale-coverage-badges";

describe("LocaleCoverageBadges", () => {
  test.each(["en", "es", "zh"] as const)("marks the current row locale in %s", async (locale) => {
    const currentLocale = ENABLED_LOCALES[0];
    const t = await getTranslator({ locale, namespace: "Client.Admin.Cms" });
    const html = await renderCoverage({ locale, currentLocale });

    expect(html).toContain(t("coverageTitle", { language: LOCALE_LABELS[currentLocale], status: t("currentTranslation") }));
    expect(html).toContain(currentLocale);
    expect(html).toContain(t("current"));
  });

  test.skipIf(ENABLED_LOCALES.length < 2)(
    "marks enabled locales without translations as missing",
    async () => {
      const currentLocale = ENABLED_LOCALES[0];
      const locale = "zh";
      const t = await getTranslator({ locale, namespace: "Client.Admin.Cms" });
      const missingLocale = ENABLED_LOCALES.find(
        (locale) => locale !== currentLocale
      );

      expect(missingLocale).toBeDefined();

      const html = await renderCoverage({ locale, currentLocale });

      expect(html).toContain(t("coverageTitle", { language: LOCALE_LABELS[missingLocale!], status: t("missingTranslation") }));
      expect(html).toContain(`>${t("missing")}<`);
    }
  );
});

async function renderCoverage({ locale, currentLocale }: { locale: Locale; currentLocale: Locale }) {
  const props = {
    locale,
    messages: await loadCatalog(locale),
    children: createElement(LocaleCoverageBadges, {
      translatedLocales: new Set([currentLocale]),
      currentLocale,
    }),
  };

  return renderToStaticMarkup(createElement(AppIntlProvider, props));
}
