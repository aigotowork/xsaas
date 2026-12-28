/** @aiPurpose Preserve native self-session device details and localized missing-value feedback. */
import { type ComponentProps } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, test, vi } from "vitest";
import { createTranslator } from "use-intl/core";
import { LOCALES, type Locale } from "@xsaas/app/config/i18n/config.ts";
import { AppIntlProvider } from "@xsaas/i18n/provider.tsx";
import { loadCatalog } from "@xsaas/i18n/message-catalogs.ts";
import { ClientNavigationProvider, type ClientNavigation } from "../../../runtime/navigation";
import { SessionsClient } from "./sessions.client";

vi.mock("@xsaas/app/generated/browser/sessions.ts", () => ({ revokeMySessionAction: vi.fn() }));

type SelfSessionView = ComponentProps<typeof SessionsClient>["sessions"][number];
const navigation: ClientNavigation = {
  pathname: "/settings/sessions", search: "", push: vi.fn(), replace: vi.fn(),
  refresh: vi.fn(), back: vi.fn(), forward: vi.fn(),
};
const nativeSession: SelfSessionView = {
  id: "current-session", createdAt: 1000, expiresAt: 61_000,
  isCurrentSession: true, authenticationType: "passkey", country: "US", city: "Seattle",
  parsedUserAgent: {
    browser: { name: "Mobile Safari", version: "18.4", major: "18" },
    device: { vendor: "Apple", model: "iPhone", type: "mobile" },
    os: { name: "iOS", version: "18.4.1" },
  },
};

async function renderSession({ locale, session }: { locale: Locale; session: SelfSessionView }) {
  const messages = await loadCatalog(locale);
  const markup = renderToStaticMarkup(<AppIntlProvider locale={locale} messages={messages}>
    <ClientNavigationProvider navigation={navigation}><SessionsClient sessions={[session]} /></ClientNavigationProvider>
  </AppIntlProvider>);
  return { markup, t: createTranslator({ locale, messages, namespace: "Client.Settings.Device" }), messages };
}

describe.each(LOCALES)("native self-session device presentation in %s", (locale) => {
  test("retains known versions, vendor and model alongside current-session and authentication labels", async () => {
    const { markup, messages } = await renderSession({ locale, session: nativeSession });
    for (const value of ["Mobile Safari", "18.4", "Apple", "iPhone", "mobile", "iOS", "18.4.1"]) {
      expect(markup).toContain(value);
    }
    expect(markup).toContain(messages.Client.Settings.Sessions.currentSessionBadge);
    expect(markup).toContain(messages.Client.Settings.Sessions.authMethodPasskey);
    expect(markup).not.toContain(messages.Client.Settings.Device.unknownVersion);
    expect(markup).not.toContain(messages.Client.Settings.Device.unknownDevice);
    expect(markup).not.toContain(messages.Client.Settings.Device.unknownModel);
    expect(markup).not.toContain(messages.Client.Settings.Sessions.deleteSessionConfirmTitle);
  });

  test("keeps partial native values and localizes only the unavailable fields", async () => {
    const session = { ...nativeSession, parsedUserAgent: {
      browser: { name: "Firefox", version: "138.0" }, device: {}, os: { name: "Linux" },
    } } satisfies SelfSessionView;
    const { markup, t } = await renderSession({ locale, session });
    const expected = t("deviceDescription", {
      browserName: "Firefox", browserVersion: "138.0", deviceVendor: t("unknownDevice"),
      deviceModel: t("unknownModel"), deviceType: t("unknownType"), osName: "Linux", osVersion: t("unknownVersion"),
    });
    expect(markup).toContain(expected);
  });

  test("uses existing localized fallbacks when native parsing has no device information", async () => {
    const { markup, t } = await renderSession({ locale, session: { ...nativeSession, parsedUserAgent: undefined } });
    const expected = t("deviceDescription", {
      browserName: t("unknownBrowser"), browserVersion: t("unknownVersion"), deviceVendor: t("unknownDevice"),
      deviceModel: t("unknownModel"), deviceType: t("unknownType"), osName: t("unknownOs"), osVersion: t("unknownVersion"),
    });
    expect(markup).toContain(expected);
  });
});
