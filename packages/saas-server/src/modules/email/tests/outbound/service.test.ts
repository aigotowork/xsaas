/** @aiPurpose Pins RFC-header safety and redacted activity recipients. */
import { expect, test, vi } from "vitest";

vi.mock("server-only", () => ({}));
const { replyHeaders, maskEmailRecipient } = await import("../../outbound/service");

test("threading drops header injection and provider IDs and trims complete tokens", () => {
  const ids = Array.from({ length: 100 }, (_, index) => `<${index}-${"x".repeat(70)}@example.org>`);
  const headers = replyHeaders({ rfcMessageId: "<latest@example.org>", references: [...ids, "provider-id", "<bad@example.org>\r\nBcc: victim@example.org"] });
  expect(headers["In-Reply-To"]).toBe("<latest@example.org>");
  expect(new TextEncoder().encode(headers.References).byteLength).toBeLessThanOrEqual(2048);
  expect(headers.References.endsWith("<latest@example.org>")).toBe(true);
  expect(headers.References).not.toContain("Bcc");
  expect(headers.References).not.toContain("provider-id");
  expect(headers).not.toHaveProperty("Message-ID");
});

test("activity addresses never expose the full local part", () => {
  expect(maskEmailRecipient("private@example.org")).toBe("p***@e***.o***");
  expect(maskEmailRecipient("invalid")).toBe("***");
});
