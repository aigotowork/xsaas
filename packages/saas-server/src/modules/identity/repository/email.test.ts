import { beforeEach, describe, expect, test, vi } from "vitest";
import type { getDB } from "@xsaas/saas-cloudflare/database/index.ts";
import { createIdentityEmailRepo } from "./recipients/index";

vi.mock("server-only", () => ({}));

const findFirst = vi.fn();
const findMany = vi.fn();
const repo = createIdentityEmailRepo({
  db: { query: { userTable: { findFirst, findMany } } } as unknown as ReturnType<typeof getDB>,
});

describe("IdentityEmailRepo", () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });

  test.each([undefined, { email: "recipient@example.com", emailVerified: false }, { email: "recipient@example.com", emailVerified: null }, { email: null, emailVerified: true }])("does not supply an unverified or absent recipient: %j", async (user) => {
    findFirst.mockResolvedValue(user);
    await expect(repo.verifiedRecipient({ userId: "user-id" })).resolves.toBeNull();
  });

  test("returns only the current verified address for the requested account", async () => {
    findFirst.mockResolvedValue({ email: "recipient@example.com", emailVerified: true });
    await expect(repo.verifiedRecipient({ userId: "user-id" })).resolves.toBe("recipient@example.com");
    expect(findFirst).toHaveBeenCalledWith({
      where: { id: "user-id" },
      columns: { email: true, emailVerified: true },
    });
  });

  test.each([[], [{ id: "first" }, { id: "second" }]])("rejects absent or ambiguous verified matches: %j", async (...users) => {
    findMany.mockResolvedValue(users);
    await expect(repo.matchVerifiedAddress({ address: "recipient@example.com" })).resolves.toBeNull();
  });

  test("looks up an exact verified address with a bounded uniqueness check", async () => {
    findMany.mockResolvedValue([{ id: "user-id" }]);
    await expect(repo.matchVerifiedAddress({ address: "Recipient@example.com" })).resolves.toBe("user-id");
    expect(findMany).toHaveBeenCalledWith({
      where: { email: "Recipient@example.com", emailVerified: true },
      columns: { id: true },
      limit: 2,
    });
  });

  test("propagates authoritative lookup failures", async () => {
    const unavailable = new Error("D1 unavailable");
    findFirst.mockRejectedValue(unavailable);
    findMany.mockRejectedValue(unavailable);
    await expect(repo.verifiedRecipient({ userId: "user-id" })).rejects.toBe(unavailable);
    await expect(repo.matchVerifiedAddress({ address: "recipient@example.com" })).rejects.toBe(unavailable);
  });
});
