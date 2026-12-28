/** @aiPurpose Verify native pagination bounds survive HTTP query coercion. */
import { ZodToJsonSchemaConverter } from "@orpc/zod/zod4";

import { describe, expect, test } from "vitest";

import { NOTIFICATION_PAGE_LIMITS, notificationPageSchema } from "@xsaas/saas-server/modules/communications/schemas/notification.schema.ts";
import { adminNotificationQuerySchema } from "./notifications.schema.ts";

describe("admin notification query transport", () => {
  test.each(["1", 1, "100", 100])("accepts an HTTP or MCP integer: %s", (limit) => {
    const result = adminNotificationQuerySchema.parse({ limit });
    expect(result).toEqual(notificationPageSchema.parse({ limit: Number(limit) }));
  });

  test("uses the native default without a query limit", () => {
    expect(adminNotificationQuerySchema.parse({})).toEqual(notificationPageSchema.parse({}));
  });

  test.each(["0", "101", "1.5", "NaN", true, [], null])("rejects a malformed or excessive limit: %s", (limit) => {
    expect(adminNotificationQuerySchema.safeParse({ limit }).success).toBe(false);
  });

  test("rejects overlong cursors and unrecognized query fields", () => {
    expect(adminNotificationQuerySchema.safeParse({ cursor: "x".repeat(513) }).success).toBe(false);
    expect(adminNotificationQuerySchema.safeParse({ userId: "another-user" }).success).toBe(false);
  });
});


test("the input JSON Schema retains native pagination bounds and default", () => {
  const converter = new ZodToJsonSchemaConverter();
  const [, schema] = converter.convert(adminNotificationQuerySchema, { strategy: "input" });
  expect(schema.properties?.limit).toMatchObject({
    type: "integer", minimum: NOTIFICATION_PAGE_LIMITS.min,
    maximum: NOTIFICATION_PAGE_LIMITS.max, default: NOTIFICATION_PAGE_LIMITS.default,
  });
});
