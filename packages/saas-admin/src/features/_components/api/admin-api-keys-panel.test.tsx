import { App } from "antd";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, test, vi } from "vitest";
import { LOCALES } from "@xsaas/app/config/i18n/config.ts";
import { loadCatalog } from "@xsaas/i18n/message-catalogs.ts";
import { AppIntlProvider } from "@xsaas/i18n/provider.tsx";
import { getTranslator } from "@xsaas/i18n/translator.ts";
import { AdminApiKeysPanel } from "./admin-api-keys-panel";

vi.mock("@xsaas/app/generated/browser/administration.ts", () => ({ createAdminApiKeyAction: vi.fn(), revokeAdminApiKeyAction: vi.fn() }));
vi.mock("@xsaas/saas-client/runtime/action.ts", () => ({ useAction: () => ({ execute: vi.fn(), isExecuting: false }) }));
vi.mock("@xsaas/saas-client/runtime/navigation.tsx", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));

test.each(LOCALES)("disables internal key creation and retains list/revoke during feature-off or outage in %s", async (locale) => {
  const messages = await loadCatalog(locale);
  const t = await getTranslator({ locale, namespace: "Client.Admin.Operations.Api" });
  const keysT = await getTranslator({ locale, namespace: "Client.Admin.CustomerApiKeys" });
  for (const featureState of ["enabled", "disabled", "unavailable"] as const) {
    const markup = renderToStaticMarkup(<AppIntlProvider locale={locale} messages={messages}><App>
      <AdminApiKeysPanel featureState={featureState} scopeOptions={[]} scopeDescriptions={{}}
        endpoints={{ rest: "https://fixture.test/internal", mcp: "https://fixture.test/mcp" }} keys={[{
          id: "internal", name: "Internal fixture", keyHint: "fixture_…tail", scopes: [], createdAt: "fixture-date", lastUsedAt: null, expiresAt: null,
        }]} />
    </App></AppIntlProvider>);
    const buttons = markup.match(/<button\b[^>]*>[\s\S]*?<\/button>/g) ?? [];
    const create = buttons.find((button) => button.replace(/<[^>]*>/g, "").replaceAll(" ", "").includes(t("createTrigger").replaceAll(" ", "")));
    const revoke = buttons.find((button) => button.replace(/<[^>]*>/g, "").replaceAll(" ", "").includes(t("revoke").replaceAll(" ", "")));
    expect(create).toBeDefined();
    expect(create?.includes("disabled")).toBe(featureState !== "enabled");
    expect(revoke).toBeDefined();
    expect(revoke).not.toContain("disabled");
    expect(markup).toContain("Internal fixture");
    if (featureState !== "enabled") {
      expect(markup).toContain(keysT(featureState === "disabled" ? "disabled" : "featureUnavailable"));
    }
  }
});
