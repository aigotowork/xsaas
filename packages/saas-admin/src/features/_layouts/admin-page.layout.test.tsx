/** @aiPurpose Verify page semantics and localized breadcrumb navigation around server-rendered children. */
import { renderToStaticMarkup } from "react-dom/server";
import { Button, Grid } from "antd";
import { expect, test, vi } from "vitest";
import { DEFAULT_LOCALE, ENABLED_LOCALES } from "@xsaas/app/config/i18n/config.ts";
import { getPathname } from "@xsaas/saas-client/runtime/navigation.tsx";
import { AppIntlProvider } from "@xsaas/i18n/provider.tsx";
import { loadCatalog } from "@xsaas/i18n/message-catalogs.ts";
import { AdminConsoleProvider } from "../_components/console/console-provider";
import { AdminConsoleLayout } from "./admin-console.layout.tsx";
import { AdminPage } from "./admin-page.layout.tsx";

vi.mock("@xsaas/saas-client/runtime/navigation.tsx", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@xsaas/saas-client/runtime/navigation.tsx")>()),
  usePathname: () => "/admin/teams/workspace",
}));

test.each(ENABLED_LOCALES)("page composition preserves semantics and localized breadcrumbs in %s", async (locale) => {
  const messages = await loadCatalog(locale);
  const markup = renderToStaticMarkup(
    <AppIntlProvider locale={locale} messages={messages}>
      <AdminConsoleProvider>
        <AdminConsoleLayout tools={<button type="button">Account</button>} sidebar={() => <nav>Collection navigation</nav>}>
          <AdminPage
            title="Object details"
            description="Current object context"
            breadcrumbs={[{ title: "Collection", href: "/admin/teams" }, { title: "Current object" }]}
            extra={<button type="button">Inspect</button>}
            variant="detail"
          >
            <section aria-label="Server content">Persisted facts</section>
          </AdminPage>
        </AdminConsoleLayout>
      </AdminConsoleProvider>
    </AppIntlProvider>,
  );

  expect(markup.match(/<h1\b/g)).toHaveLength(1);
  expect(markup).toContain("Object details</h1>");
  expect(markup).toContain(`href="${getPathname({ href: "/admin/teams", locale })}"`);
  expect(markup).toContain('aria-label="Server content"');
  expect(markup).toContain("Persisted facts");
  expect(markup).toContain("Current object context");
  expect(markup).toContain("Inspect</button>");
  expect(markup.match(/<main\b/g)).toHaveLength(1);
});

test.each([false, true])("console renders navigation and account tools when desktop=%s", async (desktop) => {
  const messages = await loadCatalog(DEFAULT_LOCALE);
  const breakpoint = vi.spyOn(Grid, "useBreakpoint").mockReturnValue({ lg: desktop });
  try {
    const markup = renderToStaticMarkup(
      <AppIntlProvider locale={DEFAULT_LOCALE} messages={messages}>
        <AdminConsoleProvider>
          <AdminConsoleLayout tools={<Button aria-label="Account tools">Account tools</Button>} sidebar={() => <nav>Collection navigation</nav>}>
            <AdminPage title="Current object">Persisted facts</AdminPage>
          </AdminConsoleLayout>
        </AdminConsoleProvider>
      </AppIntlProvider>,
    );
    const shell = messages.Client.Admin.Shell;
    expect(markup).toContain(`aria-label="${desktop ? shell.collapseMenu : shell.openMenu}"`);
    expect(markup).toContain('aria-label="Account tools"');
    expect(markup).toContain("ant-layout-header");
    expect(markup.match(/<h1\b/g)).toHaveLength(1);
    expect(markup.match(/<main\b/g)).toHaveLength(1);
  } finally {
    breakpoint.mockRestore();
  }
});
