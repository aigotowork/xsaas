/** @aiPurpose Preserve the shared ledger’s subject and audience contracts after presentation migration. */
import { renderToStaticMarkup } from "react-dom/server";
import { expect, test, vi } from "vitest";
import { ENABLED_LOCALES } from "@xsaas/app/config/i18n/config.ts";
import { loadCatalog } from "@xsaas/i18n/message-catalogs.ts";
import { AppIntlProvider } from "@xsaas/i18n/provider.tsx";
import { getTranslator } from "@xsaas/i18n/translator.ts";
import { TEAM_KEY_SCOPES } from "@xsaas/saas-server/runtime/operation/scopes.ts";
import { AdminApiKeysLedger } from "./admin-api-keys-ledger";

vi.mock("@xsaas/app/generated/browser/administration.ts", () => ({ revokeCustomerApiKeyAction: vi.fn() }));

test.each(ENABLED_LOCALES)("preserves subject and team-scoped reach in the %s ledger", async (locale) => {
  const t = await getTranslator({ locale, namespace: "Client.ApiScopeSummary" });
  const markup = renderToStaticMarkup(<AppIntlProvider locale={locale} messages={await loadCatalog(locale)}>
    <AdminApiKeysLedger apiKeys={[{
      id: "fixture-key", name: "fixture-name", keyPrefix: "fixture_", last4: "last", scopes: [...TEAM_KEY_SCOPES],
      createdAt: new Date("2026-01-01T00:00:00.000Z"), lastUsedAt: null, expiresAt: null, subject: "fixture-subject",
    }]} renderSubject={(key) => key.subject} scopeTeamIdOf={() => "fixture-team"} ownerIdOf={() => "fixture-owner"} onRevoked={() => {}} />
  </AppIntlProvider>);
  expect(markup).toContain("fixture-subject");
  expect(markup).toContain("fixture-name");
  expect(markup).toContain(t("fullAccess"));
});
