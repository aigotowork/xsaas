/** @aiPurpose Pin localized compact disclosure and detailed fallback semantics without starting a browser. */
import { renderToStaticMarkup } from "react-dom/server";
import { expect, test } from "vitest";

import { ExternalResourceLinks } from "@xsaas/saas-admin/features/_components/console/external-resource-links.tsx";
import { LOCALES, type Locale } from "@xsaas/app/config/i18n/config.ts";
import { loadCatalog } from "@xsaas/i18n/message-catalogs.ts";
import { AppIntlProvider } from "@xsaas/i18n/provider.tsx";
import type { ExternalResource } from "@xsaas/saas-server/modules/external-resources/index.ts";

const resource: ExternalResource = {
  id: "google-project-fork", kind: "googleOAuth", provider: "google", category: "identity",
  areas: ["config", "auth"], configurationKeys: ["GOOGLE_CLOUD_PROJECT_ID"], bindings: [],
  target: { name: "fork-owned <identity>", accountId: null, mode: null },
  actions: [{ id: "credentials", href: "https://console.cloud.google.com/auth/clients", scope: "service", missingKeys: ["GOOGLE_CLOUD_PROJECT_ID"] }],
};

test.each(LOCALES)("keeps shortcut identity and actions in one row with local icon disclosure in %s", async (locale) => {
  const copy = (await loadCatalog(locale)).Client.Admin.Resources;
  const html = await renderLinks({ locale });
  expect(html).toContain(copy.kinds.googleOAuth.name);
  expect(html).toContain("fork-owned &lt;identity&gt;");
  expect(html).toContain(copy.actions.credentials);
  expect(html).not.toContain(copy.scopes.service);
  expect(html).not.toContain(copy.kinds.googleOAuth.purpose);
  expect(html).not.toContain("<details");
  expect(html).toContain(`aria-label="${copy.technicalDetails}: ${copy.kinds.googleOAuth.name}"`);
  expect(html).toContain('aria-expanded="false"');
  expect(html).toContain(`href="${resource.actions[0].href}"`);
  expect(html).toContain('target="_blank"');
  expect(html).toContain('rel="noopener noreferrer"');
});

test.each(LOCALES)("shows directory purpose without repeating action scope or missing keys in %s", async (locale) => {
  const copy = (await loadCatalog(locale)).Client.Admin.Resources;
  const html = await renderLinks({ locale, variant: "detailed" });
  expect(html).not.toContain("<details");
  expect(html).toContain(copy.kinds.googleOAuth.purpose);
  expect(html).not.toContain(copy.missingKeys);
  expect(html).not.toContain(copy.scopes.service);
  expect(html).not.toContain("Client.Admin.Resources.");
});

test.each(LOCALES)("keeps a Stripe configuration conflict visible alongside the actual account in %s", async (locale) => {
  const copy = (await loadCatalog(locale)).Client.Admin.Resources;
  const stripe: ExternalResource = { ...resource, id: "stripe", kind: "stripe", provider: "stripe", category: "billing",
    target: { name: "acct_Actual", accountId: "acct_Actual", mode: "test" },
    stripeIdentity: { source: "credentials", configuredAccountId: "acct_Expected", expectedMode: "live", conflict: true } };
  const html = await renderLinks({ locale, resources: [stripe] });
  expect(html).toContain("acct_Actual");
  expect(html).toContain(copy.modes.test);
  expect(html).toContain(copy.identity.conflict);
  expect(html).not.toContain("acct_Expected");
});

test.each(LOCALES)("omits resource shortcut chrome when there are no resources in %s", async (locale) => {
  expect(await renderLinks({ locale, resources: [] })).toBe("");
  expect(await renderLinks({ locale, variant: "detailed", resources: [] })).toBe("");
});

async function renderLinks({ locale, variant, resources = [resource] }: { locale: Locale; variant?: "compact" | "detailed"; resources?: readonly ExternalResource[] }) {
  const messages = await loadCatalog(locale);
  return renderToStaticMarkup(
    <AppIntlProvider locale={locale} messages={messages}>
      <ExternalResourceLinks resources={resources} variant={variant} />
    </AppIntlProvider>,
  );
}
