import { App } from "antd";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, test, vi } from "vitest";
import { LOCALES } from "@xsaas/app/config/i18n/config.ts";
import { loadCatalog } from "@xsaas/i18n/message-catalogs.ts";
import { AppIntlProvider } from "@xsaas/i18n/provider.tsx";
import { getTranslator } from "@xsaas/i18n/translator.ts";
import type { AdminCustomerApiKeyWorkspace } from "@xsaas/saas-server/modules/account/administration/index.ts";
import { adminCustomerApiKeyQuerySchema } from "@xsaas/saas-server/modules/identity/schemas/admin-customer-api-key.schema.ts";
import { CustomerKeyWorkbench } from "./customer-key-workbench";

vi.mock("@xsaas/saas-client/runtime/navigation.tsx", () => ({ Link: ({ href, children }: { href: string; children: import("react").ReactNode }) => <a href={href}>{children}</a>, useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }) }));
vi.mock("@xsaas/app/generated/browser/administration.ts", () => ({ revokeCustomerApiKeyAction: vi.fn() }));
vi.mock("@xsaas/saas-client/runtime/action.ts", () => ({ useAction: () => ({ execute: vi.fn(), isPending: false }) }));

test.each(LOCALES)("distinguishes disabled, unavailable, empty and filtered-empty in %s", async (locale) => {
  const messages = await loadCatalog(locale);
  const t = await getTranslator({ locale, namespace: "Client.Admin.CustomerApiKeys" });
  const query = adminCustomerApiKeyQuerySchema.parse({});
  const base: AdminCustomerApiKeyWorkspace = { items: [], totalCount: 0, page: 1, pageSize: query.pageSize, featureState: "enabled", audit: null };
  for (const scene of [
    { query, workspace: base, invalid: false, expected: "empty" },
    { query: { ...query, query: "not-found" }, workspace: base, invalid: false, expected: "filteredEmpty" },
    { query, workspace: { ...base, featureState: "disabled" as const }, invalid: false, expected: "disabled" },
    { query, workspace: { ...base, featureState: "unavailable" as const }, invalid: false, expected: "featureUnavailable" },
    { query, workspace: null, invalid: false, expected: "unavailable" },
    { query, workspace: null, invalid: true, expected: "invalidQuery" },
  ] as const) {
    const markup = renderToStaticMarkup(<AppIntlProvider locale={locale} messages={messages}><App>
      <CustomerKeyWorkbench query={scene.query} workspace={scene.workspace} invalid={scene.invalid} />
    </App></AppIntlProvider>);
    expect(markup).toContain(t(scene.expected));
    expect(markup).not.toContain("Client.Admin.CustomerApiKeys.");
    expect(markup).toContain('href="/admin/config?section=switches"');
    expect(markup).toContain('href="/admin/api"');
  }
});
