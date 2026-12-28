/** @aiPurpose Verify each localized service section renders actionable statuses without input values. */
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, test } from "vitest";

import type { ConfigDiagnostics as SafeConfigDiagnostics } from "@xsaas/app/config/contracts.ts";
import { getConfigDefinitions } from "@xsaas/app/config/definitions.ts";
import { resolveConfigDiagnostics } from "@xsaas/app/config/resolve.ts";
import { LOCALES, type Locale } from "@xsaas/app/config/i18n/config.ts";
import { loadCatalog } from "@xsaas/i18n/message-catalogs.ts";
import { AppIntlProvider } from "@xsaas/i18n/provider.tsx";
import { getTranslator } from "@xsaas/i18n/translator.ts";

import { CONFIG_SECTIONS, configVariableSection, type ConfigSection } from "../sections";
import { ConfigDiagnostics } from "./config-diagnostics";

const environment = {
  GOOGLE_CLIENT_ID: "google-client-admin-canary",
  GOOGLE_CLIENT_SECRET: "google-secret-admin-canary",
  CLOUDFLARE_API_TOKEN: "cloudflare-token-admin-canary",
  NEXT_PUBLIC_TURNSTILE_SITE_KEY: "turnstile-site-admin-canary",
  STRIPE_SECRET_KEY: "sk_test_admin_canary",
  NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY: "pk_test_admin_canary",
  STRIPE_WEBHOOK_SECRET: "whsec_admin_canary",
  STRIPE_PRICE_FORKED_PRODUCT_YEAR: "price_admin_canary",
  FEATURE_GOOGLE_LOGIN_ENABLED: "false",
  FEATURE_BILLING_CHECKOUT_ENABLED: "false",
  FEATURE_TURNSTILE_ENABLED: "invalid-switch-admin-canary",
};

describe.each(LOCALES)("configuration diagnostics (%s)", (locale) => {
  test.each(CONFIG_SECTIONS)("renders localized %s statuses and summaries outside disclosures", async (section) => {
    const t = await getTranslator({ locale, namespace: "Client.Admin.Config" });
    const diagnostics = resolveConfigDiagnostics({ environment });
    const html = await renderDiagnostics({ diagnostics, section, locale });
    const text = html.replace(/<[^>]*>/g, "");
    const selected = diagnostics.variables.filter((variable) => configVariableSection(variable) === section);
    expect(selected.length).toBeGreaterThan(0);
    for (const variable of diagnostics.variables) {
      expect(html.includes(`<code>${variable.definition.name}</code>`)).toBe(configVariableSection(variable) === section);
    }
    for (const variable of selected) {
      expect(text).toContain(t(`statuses.${variable.status}`));
    }
    expect(text).toContain(t("noticeDescription"));
    expect(html).toContain('role="button"');
    expect(html).toContain('aria-expanded="false"');
    const disclosureIcons = Array.from(html.matchAll(/<svg\b[^>]*>/g), (match) => match[0]).filter((svg) => svg.includes("lucide-chevron-right"));
    expect(disclosureIcons).toHaveLength(selected.length);
    for (const icon of disclosureIcons) {
      expect(icon).toContain('aria-hidden="true"');
      expect(icon).toContain('focusable="false"');
    }
    expect(html).not.toContain('aria-label="collapsed"');
    expect(html).not.toContain('aria-label="expanded"');
    expect(html).not.toContain("Client.Admin.Config.");
    expect(html).not.toContain("<input");
    const summary = selected.some((variable) => variable.status === "invalid") ? t("summary.invalid", { count: 1 }) : t("summary.invalid", { count: 0 });
    expect(html.indexOf(summary)).toBeGreaterThan(-1);
    expect(html.indexOf(summary)).toBeLessThan(html.indexOf(`<code>${selected[0].definition.name}</code>`));
    expect(html).toContain(`aria-label="${t("noticeTitle")}"`);
    for (const value of Object.values(environment)) {
      if (value !== "false") {
        expect(html).not.toContain(value);
      }
    }
    expect(JSON.stringify(diagnostics)).not.toContain("admin-canary");
  });

  test("supplies localized metadata for every core variable and forked catalog prices", async () => {
    const catalog = await loadCatalog(locale);
    const variables = catalog.Client.Admin.Config.variables;
    for (const definition of getConfigDefinitions({ priceKeys: ["STRIPE_PRICE_FORKED_PRODUCT_YEAR"] })) {
      const key = definition.name.startsWith("STRIPE_PRICE_") ? "STRIPE_PRICE" : definition.name;
      expect(variables, `${locale}: ${definition.name}`).toHaveProperty(key);
      const metadata = variables[key as keyof typeof variables];
      for (const field of ["purpose", "source", "requirement"] as const) {
        expect(metadata[field].trim().length).toBeGreaterThan(0);
      }
    }
  });

  test("uses reason codes rather than arbitrary diagnostic messages", async () => {
    const t = await getTranslator({ locale, namespace: "Client.Admin.Config" });
    const diagnostics = resolveConfigDiagnostics({ environment });
    const withUnsafeMessage = {
      ...diagnostics,
      variables: diagnostics.variables.map((variable) => ({
        ...variable,
        issues: variable.issues.map((issue) => ({ ...issue, message: "private-diagnostic-message-canary" })),
      })),
    };
    const html = await renderDiagnostics({ diagnostics: withUnsafeMessage, section: "switches", locale });
    expect(html).toContain(t("issues.invalid"));
    expect(html).not.toContain("private-diagnostic-message-canary");
  });
});

async function renderDiagnostics({ diagnostics, section, locale }: { diagnostics: SafeConfigDiagnostics; section: ConfigSection; locale: Locale }) {
  const messages = await loadCatalog(locale);
  const props = { locale, messages, children: createElement(ConfigDiagnostics, { diagnostics, section, resources: [] }) };
  return renderToStaticMarkup(createElement(AppIntlProvider, props));
}
