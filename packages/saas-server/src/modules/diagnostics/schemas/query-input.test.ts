/** @aiPurpose Pin discovered inbox parameter validation and canonical transport to domain paging rules. */
import { expect, test } from "vitest";
import { NOTIFICATION_PAGE_LIMITS } from "@xsaas/saas-server/modules/communications/schemas/notification.schema.ts";
import { parseDatabaseScenarioParameters, serializeDatabaseScenarioParameters } from "./database-scenario.schema.ts";

test.each<Record<string, string>>([
  {}, { userId: "" }, { userId: "owner", beforeAt: "2026-01-01T00:00:00Z" },
  { userId: "owner", beforeId: "publication" }, { userId: "owner", unreadOnly: "yes" },
  { userId: "owner", beforeAt: "invalid", beforeId: "publication" },
  { userId: "owner", limit: String(NOTIFICATION_PAGE_LIMITS.max + 1) },
  { userId: "owner", limit: "0" }, { userId: "owner", limit: "1.5" },
  { userId: "owner", extra: "value" },
])("inbox rejects invalid parameters %j before a repository is involved", (parameters) => {
  expect(() => parseDatabaseScenarioParameters({ id: "notification-inbox", parameters })).toThrow();
});

test("inbox parses optional controls and paired cursor once and serializes canonical instants", () => {
  const input = parseDatabaseScenarioParameters({ id: "notification-inbox", parameters: {
    userId: "owner", unreadOnly: "false", beforeAt: "2026-01-01T03:00:00+03:00", beforeId: "publication", limit: String(NOTIFICATION_PAGE_LIMITS.max),
  } });
  expect(input.parameters).toEqual({ userId: "owner", unreadOnly: false, beforeAt: Date.parse("2026-01-01T00:00:00Z"), beforeId: "publication", limit: NOTIFICATION_PAGE_LIMITS.max });
  expect(serializeDatabaseScenarioParameters(input)).toEqual({ userId: "owner", unreadOnly: "false", beforeAt: "2026-01-01T00:00:00.000Z", beforeId: "publication", limit: String(NOTIFICATION_PAGE_LIMITS.max) });
  expect(parseDatabaseScenarioParameters({ id: "notification-inbox", parameters: { userId: "owner", unreadOnly: "", beforeAt: "", beforeId: "", limit: "" } }).parameters)
    .toEqual({ userId: "owner", unreadOnly: undefined, beforeAt: undefined, beforeId: undefined, limit: undefined });
});
