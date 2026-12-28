/** @aiPurpose Verify native tab navigation and the unavailable-state presentation in each locale. */
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, test, vi } from "vitest";
import { resolveConfigDiagnostics } from "@xsaas/app/config/resolve.ts";
import { LOCALES } from "@xsaas/app/config/i18n/config.ts";
import { loadCatalog } from "@xsaas/i18n/message-catalogs.ts";
import { AppIntlProvider } from "@xsaas/i18n/provider.tsx";
import { getTranslator } from "@xsaas/i18n/translator.ts";

import { CONFIG_SECTIONS } from "../sections";
import { ConfigWorkspace } from "./config-workspace";

vi.mock("./feature-switches", () => ({ FeatureSwitches: () => null }));
vi.mock("./config-diagnostics", () => ({ ConfigDiagnostics: () => null }));
vi.mock("@xsaas/saas-client/runtime/navigation.tsx", () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }) }));

test.each(LOCALES)("renders standard active tabs and explicit unavailable feedback in %s", async (locale) => {
  const messages = await loadCatalog(locale);
  const t = await getTranslator({ locale, namespace: "Client.Admin.Config" });
  const props = { locale, messages, children: createElement(ConfigWorkspace, {
    section: "switches", diagnostics: resolveConfigDiagnostics({ environment: {} }),
    features: null, history: [], resources: [],
  }) };
  const html = renderToStaticMarkup(createElement(AppIntlProvider, props));
  expect(html).toContain('role="tablist"');
  expect(html).toContain('role="tab"');
  expect(html).toContain('aria-selected="true"');
  expect(html).toContain('role="tabpanel"');
  for (const section of CONFIG_SECTIONS) {
    expect(html).toContain(t(`sections.${section}`));
  }
  expect(html).toContain(t("switches.unavailable"));
  expect(html).toContain(t("switches.refresh"));
  expect(html).not.toContain(t("switches.noHistory"));
});
