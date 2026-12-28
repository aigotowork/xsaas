/** @aiPurpose Verify exact communication investigation scopes and reject unsafe return destinations. */
import { expect, test } from "vitest";
import { mailReturnHref } from "./navigation";
import { feedbackCollectionQuery, feedbackReturnHref } from "../feedback/navigation";
import { notificationCollectionQuery } from "../notifications/navigation";

test.each([
  "/admin/mail?attention=1&cursor=opaque%2Bcursor",
  "/admin/mail/sent?type=support-contact&submission=unknown&delivery=unobserved&createdAfter=2026-10-01T00%3A00%3A00Z&createdBefore=2026-11-01T00%3A00%3A00Z&cursor=opaque&messageId=mail-1",
  "/admin/mail/conversation-1?cursor=message-page&returnTo=%2Fadmin%2Fmail%3Fattention%3D1",
  "/admin/feedback/feedback-1?page=3&pageSize=25&source=web_form&state=new&contactPage=2",
])("preserves complete mail or originating feedback investigation %s", (href) => {
  expect(mailReturnHref(href)).toBe(href);
});

test.each([undefined, "https://example.net/admin/mail", "//example.net/admin/mail", "/admin/mail/../users", "/admin/mail\\evil", "/admin/mail?x=\n", "/admin/mail#fragment", "/admin/mailbox", "/admin/mail?x=" + "x".repeat(8_192)])("falls back for an unsafe mail return value %s", (value) => {
  expect(mailReturnHref(value)).toBe("/admin/mail");
});

test("feedback scope excludes contact pagination and accepts only feedback detail return paths", () => {
  const query = feedbackCollectionQuery({ page: 4, pageSize: 10, state: "new", source: "public_api" });
  expect(Object.fromEntries(query)).toEqual({ page: "4", pageSize: "10", state: "new", source: "public_api" });
  expect(feedbackCollectionQuery({ page: 1, pageSize: 25 }).has("state")).toBe(false);
  expect(feedbackReturnHref(`/admin/feedback/original?${query}&contactPage=2`)).toBe(`/admin/feedback/original?${query}&contactPage=2`);
  expect(feedbackReturnHref("/admin/notifications/publication")).toBeNull();
  expect(feedbackReturnHref("//example.net/admin/feedback/original")).toBeNull();
});

test("notification detail scope retains contextual user and native cursor without a fake total", () => {
  const query = notificationCollectionQuery({ userId: "user-1", cursor: "opaque+page/=" });
  expect(Object.fromEntries(query)).toEqual({ userId: "user-1", cursor: "opaque+page/=" });
  expect(notificationCollectionQuery({}).toString()).toBe("");
});
