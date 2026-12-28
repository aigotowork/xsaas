/** @aiPurpose Pin canonical replay input, safe destinations and bounded multilingual notification text. */
import { expect, test } from "vitest";
import { LOCALES } from "@xsaas/app/config/i18n/config.ts";
import { notificationCommandSchema } from "@xsaas/saas-server/modules/communications/schemas/notification.schema.ts";
import { isNotificationTargetAllowed, normalizeNotificationCommand } from "./rules";
import type { NotificationCommand } from "./model/index";

test("normalization is stable across property order, locale order and line endings", () => {
  const input = command();
  const variants = LOCALES.map((locale) => ({ locale, title: " Title ", body: " Body\r\nsecond line " }));
  const first = normalizeNotificationCommand({ ...input, content: { ...input.content, variants } });
  const second = normalizeNotificationCommand({ content: { variants: variants.toReversed(), sourceLocale: input.content.sourceLocale },
    category: input.category, recipients: input.recipients, requestedAt: input.requestedAt, requestKey: input.requestKey });
  expect(JSON.stringify(first)).toBe(JSON.stringify(second));
  expect(first.content.variants[0]).toMatchObject({ title: "Title", body: "Body\nsecond line" });
});

test("targets only admit the finite existing business destinations", () => {
  for (const target of ["/dashboard", "/dashboard/teams", "/dashboard/teams/example/billing", "/settings/security"]) {
    expect(isNotificationTargetAllowed(target)).toBe(true);
  }
  for (const target of ["//evil.example", "https://example.com/dashboard", "/dashboard?returnTo=//evil", "/dashboard#fragment", "/admin/users", "/sign-in", "/api/v1", "/mcp", "/feedback/1", "/dashboard/%2e%2e/admin", "/dashboard\\admin", "/en/dashboard"]) {
    expect(isNotificationTargetAllowed(target)).toBe(false);
    expect(() => normalizeNotificationCommand({ ...command(), content: { ...command().content, target } })).toThrow(expect.objectContaining({ code: "notification_target_not_allowed" }));
  }
});

test("locale snapshots require one complete source variant and reject controls and total overflow", () => {
  const input = command();
  const repeated = [...input.content.variants, ...input.content.variants];
  expect(() => normalizeNotificationCommand({ ...input, content: { ...input.content, variants: repeated } })).toThrow();
  expect(() => normalizeNotificationCommand({ ...input, content: { ...input.content, variants: [{ locale: LOCALES[0], title: "Title", body: "Body\u0000" }] } })).toThrow();
  if (LOCALES.length > 1) {
    expect(() => normalizeNotificationCommand({ ...input, content: { ...input.content, sourceLocale: LOCALES[1] } })).toThrow();
  }
  const huge = { ...input, content: { ...input.content, variants: LOCALES.map((locale) => ({ locale, title: "Title", body: "汉".repeat(8_000) })) } };
  if (new TextEncoder().encode(JSON.stringify(huge.content)).byteLength > 64 * 1_024) {
    expect(() => normalizeNotificationCommand(huge)).toThrow();
  }
});

test("form validation never returns untranslated messages for bounded fields", () => {
  const input = command();
  const result = notificationCommandSchema.safeParse({ ...input, content: { ...input.content, variants: [{ ...input.content.variants[0], body: "a".repeat(8_001) }] } });
  expect(result.success).toBe(false);
  expect(result.error?.issues?.every((issue) => issue.message.startsWith("Validation."))).toBe(true);
});

function command(): NotificationCommand {
  return { requestKey: "event", requestedAt: "2026-11-01T00:00:00.000Z", recipients: { type: "all-users" }, category: "system",
    content: { sourceLocale: LOCALES[0], variants: [{ locale: LOCALES[0], title: "Title", body: "Body" }] } };
}
