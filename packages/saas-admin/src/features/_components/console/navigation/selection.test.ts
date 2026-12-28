/** @aiPurpose Keep administration deep links attached to their actual collection and configuration branch. */
import { describe, expect, test } from "vitest";
import { selectAdminNavigation } from "./selection";

const paths = ["/admin", "/admin/teams", "/admin/billing", "/admin/billing/catalog", "/admin/billing/purchases", "/admin/billing/workspaces", "/admin/seo", "/admin/seo/pages", "/admin/cms", "/admin/cms/articles", "/admin/cms/navigation/main", "/admin/resources", "/admin/analytics"];

describe("administration collection selection", () => {
  test.each([
    ["/admin", "/admin"],
    ["/admin/users/person", "/admin"],
    ["/admin/teams/workspace", "/admin/teams"],
    ["/admin/billing/purchases/purchase", "/admin/billing/purchases"],
    ["/admin/billing/workspaces/workspace/operations/operation", "/admin/billing/workspaces"],
    ["/admin/billing/catalog/products/product/revision", "/admin/billing/catalog"],
    ["/admin/billing/reviews/payment/review", "/admin/billing"],
    ["/admin/seo/pages/page", "/admin/seo/pages"],
    ["/admin/cms/articles/entry", "/admin/cms/articles"],
    ["/admin/cms/navigation/main", "/admin/cms/navigation/main"],
    ["/admin/resources", "/admin/resources"],
    ["/admin/analytics", "/admin/analytics"],
  ])("%s selects %s", (pathname, expected) => {
    expect(selectAdminNavigation({ pathname, paths, aliases: [{ prefix: "/admin/users", path: "/admin" }] })).toBe(expected);
  });

  test("requires path segment boundaries and never defaults unrelated pages to users", () => {
    expect(selectAdminNavigation({ pathname: "/admin/teams-archive", paths })).toBeUndefined();
    expect(selectAdminNavigation({ pathname: "/dashboard", paths })).toBeUndefined();
  });

  test("a disabled CMS branch cannot remain selected", () => {
    expect(selectAdminNavigation({ pathname: "/admin/cms/articles/entry", paths: paths.filter((path) => !path.startsWith("/admin/cms")) })).toBeUndefined();
  });

  test("unselected collection aliases cannot activate the generic root", () => {
    expect(selectAdminNavigation({ pathname: "/admin/users/person", paths })).toBeUndefined();
    expect(selectAdminNavigation({ pathname: "/admin/library/entry", paths: ["/admin/library"] })).toBe("/admin/library");
    expect(selectAdminNavigation({ pathname: "/admin/users-archive/person", paths, aliases: [{ prefix: "/admin/users", path: "/admin" }] })).toBeUndefined();
    expect(selectAdminNavigation({ pathname: "/admin/users/person", paths: [], aliases: [{ prefix: "/admin/users", path: "/admin" }] })).toBeUndefined();
  });
});
