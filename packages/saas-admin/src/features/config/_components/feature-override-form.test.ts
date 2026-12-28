/** @aiPurpose Pin accessible Ant Design form controls, explicit inheritance and the canonical reason ceiling. */
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, test, vi } from "vitest";
import { App } from "antd";
import { FEATURE_OVERRIDE_REASON_MAX_LENGTH, type RuntimeFeatureState } from "@xsaas/app/config/features/contracts.ts";
import { LOCALES } from "@xsaas/app/config/i18n/config.ts";
import { loadCatalog } from "@xsaas/i18n/message-catalogs.ts";
import { AppIntlProvider } from "@xsaas/i18n/provider.tsx";
import { getTranslator } from "@xsaas/i18n/translator.ts";

import { FeatureOverrideForm } from "./feature-override-form";

vi.mock("@xsaas/app/generated/browser/administration.ts", () => ({ updateFeatureOverrideAction: vi.fn() }));
vi.mock("@xsaas/saas-client/runtime/action.ts", () => ({ useAction: () => ({ execute: vi.fn(), isPending: false }) }));
vi.mock("@xsaas/saas-client/runtime/navigation.tsx", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));

const feature: RuntimeFeatureState = {
  key: "googleLogin", defaultValue: true, overrideValue: null, requested: true, configured: false, enabled: false,
  revision: 0, updatedAt: null, updatedByUserId: null,
};

test.each(LOCALES)("renders labelled inherit/on/off and required bounded reason in %s", async (locale) => {
  const messages = await loadCatalog(locale);
  const t = await getTranslator({ locale, namespace: "Client.Admin.Config.switches" });
  const props = { locale, messages, children: createElement(App, null, createElement(FeatureOverrideForm, { feature })) };
  const html = renderToStaticMarkup(createElement(AppIntlProvider, props));
  for (const key of ["choice", "inherit", "on", "off", "reason", "save", "refresh"] as const) {
    expect(html).toContain(t(key));
  }
  expect(html).toContain('method="post"');
  expect(html.match(/type="radio"/g)).toHaveLength(3);
  expect(html.match(/checked=""/g)).toHaveLength(1);
  expect(html).toContain('aria-required="true"');
  expect(html).toContain(`maxLength="${FEATURE_OVERRIDE_REASON_MAX_LENGTH}"`);
  expect(html).toContain('for="feature-googleLogin_reason"');
  expect(html).toContain('id="feature-googleLogin_reason"');
  expect(html).not.toContain("Client.Admin.Config.");
});
