/** @aiPurpose Verify localized Ant Design notification labels and escaped historical content. */
import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { App, ConfigProvider } from "antd";
import { expect, test, vi } from "vitest";

import { LOCALES } from "@xsaas/app/config/i18n/config.ts";
import { loadCatalog } from "@xsaas/i18n/message-catalogs.ts";
import { AppIntlProvider } from "@xsaas/i18n/provider.tsx";
import { getTranslator } from "@xsaas/i18n/translator.ts";
import type { AdminNotification } from "@xsaas/saas-server/modules/notifications/index.ts";

import { NotificationComposer } from "./notification-composer";
import { NotificationDetail } from "./notification-detail";
import { NotificationRecords } from "./notification-records";

vi.mock("server-only", () => ({}));
vi.mock("@xsaas/saas-client/runtime/navigation.tsx", () => ({
  Link: ({ children, href }: { children: ReactNode; href: string }) => <a href={href}>{children}</a>,
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
}));
// Server actions must remain idle while inspecting real controls during SSR.
vi.mock("@xsaas/app/generated/browser/notification-admin.ts", () => ({
  adminSendNotificationAction: () => {
    throw new Error("Unexpected publication during SSR");
  },
  adminPreviewNotificationRecipientsAction: () => {
    throw new Error("Unexpected preview during SSR");
  },
  adminFindNotificationByRequestAction: () => {
    throw new Error("Unexpected lookup during SSR");
  },
}));

const publication: AdminNotification = {
  notificationId: "publication-id", status: "completed", recipientCount: 1,
  sourceNamespace: "admin", requestKey: "original-request-key", requestedAt: "2026-11-01T01:00:00.000Z",
  publishedAt: "2026-11-01T01:01:00.000Z", expiresAt: "2026-12-01T01:00:00.000Z", explicitExpiresAt: null,
  actorUserId: "staff-id", feedbackId: null, contactId: null,
  recipients: { type: "user", userId: "fixed-user-id" }, category: "account",
  content: { sourceLocale: "en", variants: [{ locale: "en", title: "<update> Original title", body: "First line\n<script>untrusted content</script>" }] },
};

test.each(LOCALES)("retains accessible fixed-user labels and original text in %s", async (locale) => {
  const messages = await loadCatalog(locale);
  const t = await getTranslator({ locale, namespace: "Client.Notifications" });
  const html = renderToStaticMarkup(
    <AppIntlProvider locale={locale} messages={messages}>
      <ConfigProvider>
        <App>
          <NotificationComposer storageKey="ssr-draft" fixedUserId="fixed-user-id"
            initialCommand={{
              requestKey: publication.requestKey, requestedAt: publication.requestedAt,
              recipients: publication.recipients, category: publication.category,
              content: { sourceLocale: locale, variants: [{ locale, title: "", body: "" }] },
            }} />
          <NotificationRecords items={[publication]} nextCursor={null} fixedUserId="fixed-user-id" cursor="original-cursor" />
          <NotificationDetail notification={publication} />
        </App>
      </ConfigProvider>
    </AppIntlProvider>,
  );

  for (const [id, key] of [["notification-user", "userId"], ["notification-title", "notificationTitle"], ["notification-body", "body"]] as const) {
    expect(html).toContain(`for="${id}"`);
    expect(html).toContain(`id="${id}"`);
    expect(html).toContain(t(key));
  }
  expect(html).toContain('value="fixed-user-id"');
  expect(html).toContain(t("fixedUser", { userId: "fixed-user-id" }));
  expect(html).toContain('method="post"');
  expect(html).toContain('aria-describedby="notification-title-error"');
  expect(html).toContain("&lt;update&gt; Original title");
  expect(html).toContain("&lt;script&gt;untrusted content&lt;/script&gt;");
  expect(html).toContain(publication.requestKey);
  expect(html).toContain('href="/admin/notifications/publication-id?userId=fixed-user-id&amp;cursor=original-cursor"');
  expect(html).not.toContain("<script>untrusted content</script>");
  expect(html).not.toContain("Client.Notifications.");
}, 20_000);
