/** @aiPurpose Exercise generated property calls, rich markup, raw arrays and enum keys through use-intl. */
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, test, vi } from "vitest";
import { DEFAULT_LOCALE, LOCALES } from "@xsaas/app/config/i18n/config.ts";
import { clientAdminBillingMessages, clientAdminMailInboxMessages, clientCommonMessages, clientDashboardBillingMessages, clientMcpMessages } from "@xsaas/app/generated/i18n/messages.ts";
import { MESSAGE_FALLBACKS } from "@xsaas/app/generated/i18n/fallbacks.ts";
import { loadCatalog } from "./message-catalogs";
import { getMessages, getTranslator } from "./translator";

describe("generated message functions", () => {
  test.each(LOCALES)("formats properties and dynamic keys in %s", async (locale) => {
    const [msg, source] = await Promise.all([
      getMessages({ locale, module: clientCommonMessages }),
      loadCatalog(locale),
    ]);
    expect(msg.cancel()).toBe(source.Client.Common.cancel);
    const key: "cancel" | "close" = "close";
    expect(msg.format(key)).toBe(source.Client.Common.close);
    expect(msg.cancel.raw()).toBe(source.Client.Common.cancel);
    expect(msg.cancel.has()).toBe(true);
    expect(msg.cancel).toBe(msg.cancel);
  });

  test("uses ICU plural arguments and keeps raw array values", async () => {
    const [msg, t] = await Promise.all([
      getMessages({ locale: DEFAULT_LOCALE, module: clientDashboardBillingMessages }),
      getTranslator({ locale: DEFAULT_LOCALE, namespace: "Client.Dashboard.Billing" }),
    ]);
    expect(msg.seatsFeature({ seats: 1 })).toBe(t("seatsFeature", { seats: 1 }));
    expect(msg.seatsFeature({ seats: 3 })).toBe(t("seatsFeature", { seats: 3 }));
    const [plan] = Object.keys(msg.planContent.raw() as object);
    const raw = msg.format.raw(`planContent.${plan}.features` as never) as unknown;
    expect(Array.isArray(raw)).toBe(true);
  });

  test("delegates rich and markup callbacks to use-intl", async () => {
    const msg = await getMessages({ locale: DEFAULT_LOCALE, module: clientMcpMessages });
    const t = await getTranslator({ locale: DEFAULT_LOCALE, namespace: "Client.Mcp" });
    const rich = msg.docsCrossLink.rich({ link: (chunks) => createElement("a", { href: "/docs" }, chunks) });
    const html = renderToStaticMarkup(createElement("p", null, rich));
    expect(html).toContain('<a href="/docs">');
    expect(msg.docsCrossLink.markup({ link: (chunks) => `<strong>${chunks}</strong>` })).toBe(
      t.markup("docsCrossLink", { link: (chunks) => `<strong>${chunks}</strong>` }),
    );
    expect(msg.format.rich("docsCrossLink", { link: (chunks) => chunks })).toBe(t.rich("docsCrossLink", { link: (chunks) => chunks }));
  });

  test("authored raw labels retain callable properties", async () => {
    const source = await loadCatalog(DEFAULT_LOCALE);
    const billing = await getMessages({ locale: DEFAULT_LOCALE, module: clientAdminBillingMessages });
    const inbox = await getMessages({ locale: DEFAULT_LOCALE, module: clientAdminMailInboxMessages });
    expect(billing.raw()).toBe(source.Client.Admin.Billing.raw);
    expect(inbox.raw()).toBe(source.Client.Admin.MailInbox.raw);
    expect(inbox.raw.raw()).toBe(source.Client.Admin.MailInbox.raw);
  });

  test("a missing key or ICU argument returns a localized fallback without logging values", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      const msg = await getMessages({ locale: DEFAULT_LOCALE, module: clientCommonMessages });
      // @ts-expect-error A caller without generated types can pass an unknown key; exercise its runtime fallback.
      expect(msg.format("not-a-key")).toBe(MESSAGE_FALLBACKS[DEFAULT_LOCALE]);
      const billing = await getTranslator({ locale: DEFAULT_LOCALE, namespace: "Client.Dashboard.Billing" });
      // @ts-expect-error Exercise runtime validation for a caller bypassing the generated parameter contract.
      expect(billing("seatsFeature", { unrelated: "private-user-value" })).toBe(MESSAGE_FALLBACKS[DEFAULT_LOCALE]);
      expect(log).toHaveBeenCalledWith("i18n", expect.objectContaining({ locale: DEFAULT_LOCALE, key: "not-a-key", code: "MISSING_MESSAGE" }));
      expect(JSON.stringify(log.mock.calls)).not.toContain("private-user-value");
    } finally {
      log.mockRestore();
    }
  });
});
