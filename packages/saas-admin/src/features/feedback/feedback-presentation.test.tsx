/** @aiPurpose Verify localized feedback filters, safe submitted text and exact detail scope links. */
import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { App, ConfigProvider } from "antd";
import { expect, test, vi } from "vitest";
import { LOCALES } from "@xsaas/app/config/i18n/config.ts";
import { loadCatalog } from "@xsaas/i18n/message-catalogs.ts";
import { AppIntlProvider } from "@xsaas/i18n/provider.tsx";
import { FeedbackList } from "./feedback-list";
import { FeedbackContactPanel } from "./contact-panel";

vi.mock("server-only", () => ({}));
vi.mock("@xsaas/app/generated/browser/feedback-admin.ts", () => ({
  contactFeedbackAction: () => { throw new Error("Unexpected contact during SSR"); },
  getFeedbackContactAction: () => { throw new Error("Unexpected recovery during SSR"); },
}));
vi.mock("@xsaas/saas-client/runtime/navigation.tsx", () => ({
  Link: ({ children, href }: { children: ReactNode; href: string }) => <a href={href}>{children}</a>,
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
}));

test.each(LOCALES)("feedback filters retain labels, explicit pagination and original detail scope in %s", async (locale) => {
  const messages = await loadCatalog(locale);
  const copy = messages.Client.Admin.FeedbackInbox;
  const html = renderToStaticMarkup(<AppIntlProvider locale={locale} messages={messages}><ConfigProvider><App>
    <FeedbackList query={{ page: 3, pageSize: 10, state: "new", source: "web_form" }} page={{ page: 3, pageSize: 10, totalCount: 31, entries: [{
      id: "original-feedback", excerpt: "<script>submitted feedback</script>", source: "web_form", state: "new", userId: null, hasContactEmail: false, createdAt: new Date("2026-11-01T00:00:00.000Z"),
    }] }} />
  </App></ConfigProvider></AppIntlProvider>);
  expect(html).toContain('for="feedback-state"');
  expect(html).toContain('id="feedback-state"');
  expect(html).toContain('for="feedback-source"');
  expect(html).toContain('id="feedback-source"');
  expect(html).toContain(copy.applyFilters);
  expect(html.match(/<form\b/g)).toHaveLength(1);
  expect(html).toContain('method="post"');
  expect(html).toContain('href="/admin/feedback/original-feedback?page=3&amp;pageSize=10&amp;state=new&amp;source=web_form"');
  expect(html).toContain("&lt;script&gt;submitted feedback&lt;/script&gt;");
  expect(html).not.toContain("<script>submitted feedback</script>");
  expect(html).not.toContain("Client.Admin.FeedbackInbox.");
}, 20_000);

test.each(LOCALES)("contact composition keeps fixed channel eligibility and separately paged history in %s", async (locale) => {
  const messages = await loadCatalog(locale);
  const copy = messages.Client.Admin.FeedbackInbox;
  const html = renderToStaticMarkup(<AppIntlProvider locale={locale} messages={messages}><ConfigProvider><App>
    <FeedbackContactPanel feedback={{ id: "original-feedback", contactOptions: {
      email: { available: false, reason: "feedback_email_missing" }, notification: { available: true, reason: null },
    } }} collectionQuery="page=3&state=new" contacts={{ page: 2, pageSize: 10, totalCount: 11, entries: [{
      contactId: "original-contact", requestKey: "original-key", actorUserId: "staff", createdAt: new Date("2026-11-01T00:00:00.000Z"),
      channel: "email", acceptance: { state: "accepted", targetId: "original-message" }, target: { state: "unavailable" },
    }] }} />
    <FeedbackContactPanel feedback={{ id: "unavailable-feedback", contactOptions: {
      email: { available: false, reason: "feedback_email_missing" }, notification: { available: false, reason: "feedback_user_missing" },
    } }} collectionQuery="" contacts={{ page: 1, pageSize: 10, totalCount: 0, entries: [] }} />
  </App></ConfigProvider></AppIntlProvider>);
  expect(html.match(/<form\b/g)).toHaveLength(1);
  expect(html).toContain('for="feedback-contact-subject"');
  expect(html).toContain('id="feedback-contact-text"');
  expect(html).toContain(copy.feedback_email_missing);
  expect(html).toContain(copy.contactNoChannels);
  expect(html).toContain(copy.contactAccepted);
  expect(html).toMatch(/<input\b(?=[^>]*value="email")(?=[^>]*disabled)[^>]*>/);
  expect(html).toMatch(/<input\b(?=[^>]*value="notification")(?=[^>]*checked)[^>]*>/);
  expect(html).toMatch(/<li\b(?=[^>]*title="2")(?=[^>]*ant-pagination-item-active)[^>]*>/);
}, 20_000);
