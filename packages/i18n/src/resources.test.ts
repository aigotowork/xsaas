/** @aiPurpose Prove scoped translators and providers load only their actual locale resources. */
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, test, vi } from "vitest";
import type { createTranslator } from "use-intl/core";
import type { MessageTree } from "./message-catalogs";
import { DEFAULT_LOCALE, LOCALES, type Locale } from "@xsaas/app/config/i18n/config.ts";

interface RuntimeGetTranslator {
  (options: { locale: Locale; namespace?: string }): Promise<
    ReturnType<typeof createTranslator<Record<string, string>>>
  >;
}

vi.mock("server-only", () => ({}));

beforeEach(() => {
  vi.resetModules();
});

async function observeResources() {
  const { RESOURCE_LOADERS } = await import("@xsaas/app/generated/i18n/resource-loaders.ts");
  return Object.entries(RESOURCE_LOADERS).flatMap(([locale, entries]) => Object.keys(entries).map((namespace) => ({
    locale,
    namespace,
    spy: vi.spyOn(entries as Record<string, () => Promise<unknown>>, namespace),
  })));
}

function calledResources(spies: Awaited<ReturnType<typeof observeResources>>) {
  return spies.filter(({ spy }) => spy.mock.calls.length > 0).map(({ locale, namespace }) => `${locale}:${namespace}`);
}

describe("scoped resources", () => {
  test("a concrete translator loads one domain and shares concurrent imports", async () => {
    const spies = await observeResources();
    const { getTranslator } = await import("./translator");
    const [first, second] = await Promise.all([
      getTranslator({ locale: DEFAULT_LOCALE, namespace: "Client.Common" }),
      getTranslator({ locale: DEFAULT_LOCALE, namespace: "Client.Common" }),
    ]);
    expect(first).toBe(second);
    expect(calledResources(spies)).toEqual([`${DEFAULT_LOCALE}:Client.Common`]);
    expect(spies.find(({ locale, namespace }) => locale === DEFAULT_LOCALE && namespace === "Client.Common")?.spy).toHaveBeenCalledTimes(1);
  });

  test("a serialized error key loads only its own module and reuses it", async () => {
    const spies = await observeResources();
    const { translateMessage } = await import("./translator");
    const { loadCatalog } = await import("./message-catalogs");
    const first = await translateMessage({ locale: DEFAULT_LOCALE, key: "Client.Errors.unexpected" });
    const second = await translateMessage({ locale: DEFAULT_LOCALE, key: "Client.Errors.unexpected" });
    expect(first).toBe(second);
    expect(calledResources(spies)).toEqual([`${DEFAULT_LOCALE}:Client.Errors`]);
    expect(spies.find(({ locale, namespace }) => locale === DEFAULT_LOCALE && namespace === "Client.Errors")?.spy).toHaveBeenCalledTimes(1);
    expect(first).toBe((await loadCatalog(DEFAULT_LOCALE)).Client.Errors.unexpected);
  });

  test("an extracted admin namespace avoids its parent domain resource", async () => {
    const spies = await observeResources();
    const { getTranslator } = await import("./translator");
    await getTranslator({ locale: DEFAULT_LOCALE, namespace: "Client.Admin.Billing.ConsoleCommon" });
    expect(calledResources(spies)).toEqual([`${DEFAULT_LOCALE}:Client.Admin.Billing.ConsoleCommon`]);
  });

  test("static metadata loads one owning resource and reuses its namespace translator", async () => {
    const spies = await observeResources();
    const { getStaticMetadata } = await import("./translator");
    const first = await getStaticMetadata({ locale: DEFAULT_LOCALE, namespace: "Client.Docs.ApiReference.meta" });
    const second = await getStaticMetadata({ locale: DEFAULT_LOCALE, namespace: "Client.Docs.ApiReference.meta" });
    expect(second).toEqual(first);
    expect(calledResources(spies)).toEqual([`${DEFAULT_LOCALE}:Client.Docs.ApiReference`]);
    expect(spies.find(({ locale, namespace }) => locale === DEFAULT_LOCALE && namespace === "Client.Docs.ApiReference")?.spy).toHaveBeenCalledTimes(1);
    const { loadCatalog } = await import("./message-catalogs");
    const catalog = await loadCatalog(DEFAULT_LOCALE);
    expect(first).toEqual(catalog.Client.Docs.ApiReference.meta);
  });

  test("different translators reuse their shared imported resource", async () => {
    const spies = await observeResources();
    const { getTranslator } = await import("./translator");
    await getTranslator({ locale: DEFAULT_LOCALE, namespace: "Client.Dashboard.Billing" });
    await getTranslator({ locale: DEFAULT_LOCALE, namespace: "Client.Dashboard.Billing.planContent" });
    expect(calledResources(spies)).toEqual([`${DEFAULT_LOCALE}:Client.Dashboard.Billing`]);
    expect(spies.find(({ locale, namespace }) => locale === DEFAULT_LOCALE && namespace === "Client.Dashboard.Billing")?.spy).toHaveBeenCalledTimes(1);
  });

  test("provider supply loads exactly the union of requested resources", async () => {
    const spies = await observeResources();
    const { getClientMessages } = await import("./client-messages");
    const messages = await getClientMessages({ locale: DEFAULT_LOCALE, namespaces: ["Auth.SignIn", "Common", "Auth.SignIn"] });
    expect(calledResources(spies).sort()).toEqual([`${DEFAULT_LOCALE}:Client.Auth.SignIn`, `${DEFAULT_LOCALE}:Client.Common`]);
    expect(Object.keys(messages.Client).sort()).toEqual(["Auth", "Common"]);
    expect(Object.keys(messages.Client.Auth)).toEqual(["SignIn"]);
    expect(messages).not.toHaveProperty("Emails");
  });

  test("an empty browser scope loads no locale resources", async () => {
    const spies = await observeResources();
    const { getClientMessages } = await import("./client-messages.ts");
    await expect(getClientMessages({ locale: DEFAULT_LOCALE, namespaces: [] })).resolves.toEqual({ Client: {} });
    expect(calledResources(spies)).toEqual([]);
  });

  test("root translators still support runtime-built error keys", async () => {
    const { getTranslator } = await import("./translator");
    const { loadCatalog } = await import("./message-catalogs");
    const getRuntimeTranslator = getTranslator as RuntimeGetTranslator;
    const t = await getRuntimeTranslator({ locale: DEFAULT_LOCALE });
    const messages = await loadCatalog(DEFAULT_LOCALE);
    expect(t("Client.Errors.unexpected")).toBe((messages.Client.Errors as MessageTree).unexpected);
  });

  test.each(LOCALES)("auth and marketing supply their shared action fallback in %s", async (locale) => {
    const { CLIENT_MESSAGE_SCOPES } = await import("./client-namespaces");
    const { getClientMessages } = await import("./client-messages");
    const { useMessages } = await import("./client");
    const { clientErrorsMessages } = await import("@xsaas/app/generated/i18n/messages.ts");
    const { AppIntlProvider } = await import("./provider");
    function ActionFailure() {
      const errors = useMessages(clientErrorsMessages);
      const missingServerMessage: string | undefined = undefined;
      return createElement("span", null, missingServerMessage || errors.unexpected());
    }
    for (const scope of [CLIENT_MESSAGE_SCOPES.auth, CLIENT_MESSAGE_SCOPES.marketing]) {
      const messages = await getClientMessages({ locale, namespaces: scope.namespaces });
      const props = { locale, messages, children: createElement(ActionFailure) };
      const html = renderToStaticMarkup(createElement(AppIntlProvider, props));
      expect(html).toContain((messages.Client.Errors as MessageTree).unexpected);
      expect(html).not.toContain("Client.Errors");
    }
  });
});
