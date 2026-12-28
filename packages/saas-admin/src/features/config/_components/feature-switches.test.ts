/** @aiPurpose Pin localized operational meaning, source distinctions and audit visibility. */
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, test, vi } from "vitest";

import { FEATURE_OVERRIDE_HISTORY_LIMIT } from "@xsaas/app/config/features/contracts.ts";
import { selectRuntimeFeatures } from "@xsaas/app/config/features/selector.ts";
import { resolveConfig } from "@xsaas/app/config/resolve.ts";
import { LOCALES } from "@xsaas/app/config/i18n/config.ts";
import { loadCatalog } from "@xsaas/i18n/message-catalogs.ts";
import { AppIntlProvider } from "@xsaas/i18n/provider.tsx";
import { getTranslator } from "@xsaas/i18n/translator.ts";

import { FeatureSwitches } from "./feature-switches";

vi.mock("server-only", () => ({}));
vi.mock("./feature-override-form", () => ({ FeatureOverrideForm: () => null }));

const changedAt = "2026-11-01T01:00:00.000Z";
const actorId = "staff-actor-id";
const reason = "operator supplied <incident> reason";

test.each(LOCALES)("renders persisted intent separately from actual enablement and history in %s", async (locale) => {
  const t = await getTranslator({ locale, namespace: "Client.Admin.Config" });
  const config = resolveConfig({ environment: {
    GOOGLE_CLIENT_ID: "canary-client", GOOGLE_CLIENT_SECRET: "canary-secret",
    NEXT_PUBLIC_TURNSTILE_SITE_KEY: "canary-site", TURNSTILE_SECRET_KEY: "canary-turnstile-secret",
    APP_TEST_MODE: "true", FEATURE_GOOGLE_LOGIN_ENABLED: "true",
  } });
  const features = selectRuntimeFeatures({ config, overrides: [
    { key: "googleLogin", overrideValue: false, revision: 2, updatedAt: changedAt, updatedByUserId: actorId },
    { key: "billingCheckout", overrideValue: true, revision: 1, updatedAt: changedAt, updatedByUserId: actorId },
  ] });
  expect(features.googleLogin).toMatchObject({ defaultValue: true, requested: false, configured: true, enabled: false });
  expect(features.billingCheckout).toMatchObject({ requested: true, configured: false, enabled: false });
  expect(features.turnstile).toMatchObject({ overrideValue: null, requested: true, configured: true, enabled: false });
  const messages = await loadCatalog(locale);
  const props = { locale, messages, children: createElement(FeatureSwitches, { features, history: [
    { key: "googleLogin", revision: 2, previousValue: null, value: false, actorId, reason, changedAt },
  ] }) };
  const html = renderToStaticMarkup(createElement(AppIntlProvider, props));
  const text = html.replace(/<[^>]*>/g, "");
  for (const key of ["switches.default", "switches.override", "switches.requested", "switches.deploymentSource", "switches.databaseSource", "switches.notReadyHelp", "switches.timing", "switches.features.billingCheckout.effect", "switches.features.apiKeys.title", "switches.features.apiKeys.effect", "disabled", "notReady"] as const) {
    expect(text).toContain(t(key));
  }
  expect(text).toContain(t("switches.historyDescription", { count: FEATURE_OVERRIDE_HISTORY_LIMIT }));
  expect(text).toContain(t("switches.changed", { previous: t("switches.inherit"), next: t("switches.off") }));
  expect(text).toContain(actorId);
  expect(html).toContain('aria-label="' + t("switches.historyTitle") + '"');
  expect(html).toContain("<table");
  for (const key of ["historyFeature", "historyChange", "historyActor", "historyTime"] as const) {
    expect(text).toContain(t(`switches.${key}`));
  }
  expect(html).toContain("operator supplied &lt;incident&gt; reason");
  expect(html).not.toContain("canary-");
  expect(html).not.toContain("Client.Admin.Config.");
});
