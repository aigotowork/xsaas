/** @aiPurpose Regress native form locale and administration query-state context on the server-rendered first response. */
import { renderToStaticMarkup } from "react-dom/server";
import { ProForm, ProFormSelect, ProFormText } from "@ant-design/pro-components";
import { parseAsInteger, useQueryState, useQueryStates } from "nuqs";
import { NuqsTestingAdapter } from "nuqs/adapters/testing";
import { MemoryRouter } from "react-router";
import { WorkspaceQueryAdapter } from "../../cms/[collection]/_workspace/query-adapter";
import { describe, expect, test } from "vitest";
import { AppIntlProvider } from "@xsaas/i18n/provider.tsx";
import { DEFAULT_LOCALE, ENABLED_LOCALES, type Locale } from "@xsaas/app/config/i18n/config.ts";
import { AdminConsoleProvider } from "./console-provider";

const PLACEHOLDERS: Record<Locale, { input: string; select: string }> = {
  en: { input: "Please enter", select: "Please select" },
  es: { input: "Ingrese valor", select: "Seleccione valor" },
  zh: { input: "请输入", select: "请选择" },
};

describe("administration native field locale", () => {
  test.each(ENABLED_LOCALES)("uses %s for the initial ProForm input and select", (locale) => {
    const markup = renderToStaticMarkup(
      <AppIntlProvider locale={locale} messages={{}}>
        <AdminConsoleProvider>
          <ProForm submitter={false}>
            <ProFormText name="query" />
            <ProFormSelect name="scope" options={[]} />
          </ProForm>
        </AdminConsoleProvider>
      </AppIntlProvider>,
    );
    expect(markup).toContain(`placeholder="${PLACEHOLDERS[locale].input}"`);
    expect(markup).toContain(PLACEHOLDERS[locale].select);
  });
});

describe("administration URL state boundary", () => {
  test("uses the explicit query adapter with the console provider", () => {
    const markup = renderToStaticMarkup(
      <AppIntlProvider locale={DEFAULT_LOCALE} messages={{}}>
        <AdminConsoleProvider><NuqsTestingAdapter searchParams="node=current&page=3"><QueryStateProbe /></NuqsTestingAdapter></AdminConsoleProvider>
      </AppIntlProvider>,
    );
    expect(markup).toContain("node:current,page:3");
  });

  test("uses the owning router adapter without any Next context", () => {
    const markup = renderToStaticMarkup(
      <AppIntlProvider locale={DEFAULT_LOCALE} messages={{}}>
        <AdminConsoleProvider><MemoryRouter><WorkspaceQueryAdapter><QueryStateProbe /></WorkspaceQueryAdapter></MemoryRouter></AdminConsoleProvider>
      </AppIntlProvider>,
    );
    expect(markup).toContain("node:unselected,page:1");
  });
});

function QueryStateProbe() {
  const [node] = useQueryState("node");
  const [{ page }] = useQueryStates({ page: parseAsInteger.withDefault(1) });
  return <output>{`node:${node ?? "unselected"},page:${page}`}</output>;
}
