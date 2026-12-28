/** @aiPurpose Pin collection-scope retention and reject arbitrary user detail return destinations. */
import { describe, expect, it } from "vitest";
import { DEFAULT_ADMIN_TABLE_PAGE_SIZE, MAX_ADMIN_TABLE_PAGE_SIZE } from "@xsaas/app/config/constants.ts";
import { userListQuery, userListReturnHref } from "./user-list-scope";

describe("user collection scope", () => {
  it("retains the encoded email, ban filter and server pagination through a detail route", () => {
    const scope = { emailFilter: "a+b@example.test", bannedOnly: true, page: 3, pageSize: DEFAULT_ADMIN_TABLE_PAGE_SIZE };
    const query = userListQuery(scope);
    expect(userListReturnHref(Object.fromEntries(new URLSearchParams(query)))).toBe(`/admin?${query}`);
    expect(new URLSearchParams(query).get("email")).toBe(scope.emailFilter);
  });

  it.each([
    { page: "0" }, { page: "NaN" }, { page: "1.5" }, { page: ["2", "3"] },
    { pageSize: String(MAX_ADMIN_TABLE_PAGE_SIZE + 1) }, { email: ["a", "b"] },
  ])("falls back for invalid collection parameters %j", (query) => {
    expect(userListReturnHref(query)).toBe("/admin");
  });

  it("only builds the owned collection path and ignores a supplied return destination", () => {
    const result = userListReturnHref({ returnTo: "https://outside.example.test/", redirect: "//outside.example.test/", email: "staff@example.test" });
    expect(result.startsWith("/admin?")).toBe(true);
    expect(result).not.toContain("outside");
    expect(new URLSearchParams(result.slice("/admin?".length)).get("email")).toBe("staff@example.test");
  });
});
