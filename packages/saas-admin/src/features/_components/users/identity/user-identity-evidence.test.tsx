/** @aiPurpose Verify machine email identifiers select the intended localized diagnostic labels. */
import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, test, vi } from "vitest";
import { LOCALES } from "@xsaas/app/config/i18n/config.ts";
import { clientAdminUserDetailMessages } from "@xsaas/app/generated/i18n/messages.ts";
import { loadCatalog } from "@xsaas/i18n/message-catalogs.ts";
import { AppIntlProvider } from "@xsaas/i18n/provider.tsx";
import { getMessages } from "@xsaas/i18n/translator.ts";
import type { AdminIdentityDiagnostics } from "@xsaas/saas-server/modules/account/administration/native-identity/contracts.ts";
import { UserIdentityEvidence } from "./user-identity-evidence";

vi.mock("antd", async (original) => ({
  ...await original<typeof import("antd")>(),
  Collapse: ({ items }: { items: { key: string; children: ReactNode }[] }) => <>{items.map((item) => <section key={item.key}>{item.children}</section>)}</>,
}));

test.each(LOCALES)("renders authentication email types and rejected submissions in %s", async (locale) => {
  const now = new Date("2026-11-03T00:00:00Z");
  const diagnostics: AdminIdentityDiagnostics = {
    events: [], eventsTruncated: false, emailsTruncated: false, capturedAt: now,
    emails: ["email-verification", "password-reset"].map((type) => ({
      id: type, type, createdAt: now, acceptedAt: null, submission: "not-accepted", delivery: "unobserved", failureCode: null,
    })),
  };
  const markup = renderToStaticMarkup(<AppIntlProvider locale={locale} messages={await loadCatalog(locale)}>
    <UserIdentityEvidence diagnostics={diagnostics} />
  </AppIntlProvider>);
  const t = await getMessages({ locale, module: clientAdminUserDetailMessages });
  expect(markup).toContain(t.authEmailType({ type: "email_verification" }));
  expect(markup).toContain(t.authEmailType({ type: "password_reset" }));
  expect(markup).toContain(t.authEmailSubmission({ state: "not_accepted" }));
  expect(markup).not.toContain(t.authEmailType({ type: "unknown" }));
});
