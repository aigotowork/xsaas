import { describe, expect, it } from "vitest";
import { ADMIN_TEAMS_PATH, DEFAULT_ADMIN_TABLE_PAGE_SIZE, MAX_ADMIN_TABLE_PAGE_SIZE } from "@xsaas/app/config/constants.ts";
import { teamListHref, teamReturnHref } from "./navigation";

describe("workspace collection return links", () => {
  it("preserves the server query and pagination through detail navigation", () => {
    const scope = { page: 3, pageSize: DEFAULT_ADMIN_TABLE_PAGE_SIZE, search: "owner+finance@example.com & shared" };
    const href = teamListHref(scope);
    expect(teamReturnHref(href)).toBe(href);
    expect(new URLSearchParams(href.split("?")[1]).get("search")).toBe(scope.search);
  });
  it.each([undefined, [ADMIN_TEAMS_PATH], "https://external.example/admin/teams", "//external.example/admin/teams", "/admin/teams-other", `${ADMIN_TEAMS_PATH}?page=0`, `${ADMIN_TEAMS_PATH}?pageSize=${MAX_ADMIN_TABLE_PAGE_SIZE + 1}`, `${ADMIN_TEAMS_PATH}#section`].map((value) => ({ value })))("rejects an unrelated or invalid return scope: $value", ({ value }) => {
    expect(teamReturnHref(value)).toBe(ADMIN_TEAMS_PATH);
  });
  it("drops unrelated query parameters and supplies valid defaults", () => {
    expect(teamReturnHref(`${ADMIN_TEAMS_PATH}?redirect=https://external.example`)).toBe(teamListHref({ page: 1, pageSize: DEFAULT_ADMIN_TABLE_PAGE_SIZE, search: "" }));
  });
});
