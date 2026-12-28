import { afterEach, describe, expect, test, vi } from "vitest";
import { adminRouteContext } from "../testing/route-context.fixture";
import type { AdminFeatureContribution, AdminScreenContribution } from "./contracts";
import { composeAdminFeatures } from "./compose";

const context = adminRouteContext();
afterEach(() => context.queryClient.clear());
const load = async () => ({ loadScreen: async () => null });

function compose(screens: readonly AdminScreenContribution[]) {
  return composeAdminFeatures({ context, features: [{ key: "fixture", screens }] });
}

describe("selected Admin contributions", () => {
  test("preserves installed screens and their navigation while filtering disabled capabilities", () => {
    const selected = { key: "identity", screens: [{ path: "/admin", load }] };
    const content = { key: "cms", screens: [{ path: "/admin/cms", load, capability: "cms" }] } satisfies AdminFeatureContribution;
    expect(composeAdminFeatures({ features: [selected, content], context: { ...context, capabilities: { cms: false } } })).toEqual(selected.screens);
    expect(composeAdminFeatures({ features: [], context })).toEqual([]);
  });

  test("rejects duplicate feature identities even if their paths differ", () => {
    expect(() => composeAdminFeatures({ context, features: [
      { key: "identity", screens: [{ path: "/admin", load }] },
      { key: "identity", screens: [{ path: "/admin/teams", load }] },
    ] })).toThrow("Duplicate Admin feature");
  });

  test.each([
    ["/admin/users/:userId", "/admin/users/:id"],
    ["/admin/teams", "/admin/Teams"],
    ["/admin/teams", "/admin/teams/"],
  ])("rejects equivalent route ownership %s and %s", (first, second) => {
    expect(() => compose([{ path: first, load }, { path: second, load }])).toThrow("Duplicate Admin route");
  });

  test.each(["/", "/settings", "/administration"])("refuses paths outside the Admin mount: %s", (path) => {
    expect(() => compose([{ path, load }])).toThrow("outside its mount");
  });

  test("requires exactly one implementation", () => {
    expect(() => compose([{ path: "/admin" }])).toThrow("exactly one");
    expect(() => compose([{ path: "/admin", load, createRoute: () => ({ path: "/admin" }) }])).toThrow("exactly one");
  });

  test("materializes a route once and preserves its declared path", () => {
    const createRoute = vi.fn(() => ({ path: "/admin/cms/articles", children: [{ index: true }, { path: "new" }, { path: ":id" }] }));
    const [screen] = compose([{ path: "/admin/cms/articles", createRoute }]);
    expect(screen.createRoute?.(context)).toBe(createRoute.mock.results[0].value);
    expect(screen.createRoute?.(context)).toBe(createRoute.mock.results[0].value);
    expect(createRoute).toHaveBeenCalledOnce();
    expect(() => compose([{ path: "/admin", createRoute: () => ({ path: "/settings" }) }])).toThrow("changed its declared path");
  });

  test("permits pathless layout children while retaining nested ownership checks", () => {
    expect(compose([{ path: "/admin/custom", createRoute: () => ({ path: "/admin/custom", children: [{ children: [{ path: "details" }] }] }) }])).toHaveLength(1);
    expect(() => compose([{ path: "/admin/custom", createRoute: () => ({ path: "/admin/custom", children: [{ path: "/settings" }] }) }])).toThrow("outside its parent");
  });

  test("rejects conflicts hidden inside contributed nested routes", () => {
    expect(() => compose([
      { path: "/admin/cms/articles", createRoute: () => ({ path: "/admin/cms/articles", children: [{ path: "new" }] }) },
      { path: "/admin/cms/articles/new", load },
    ])).toThrow("Duplicate Admin route");
  });

  test("disabled features still own unique feature identities", () => {
    expect(() => composeAdminFeatures({ context: { ...context, capabilities: { cms: false } }, features: [
      { key: "cms", screens: [{ path: "/admin/cms", load, capability: "cms" }] },
      { key: "cms", screens: [{ path: "/admin/other", load }] },
    ] })).toThrow("Duplicate Admin feature");
  });

  test.each([
    ["/admin/users/:userId", "/admin/users/:id"],
    ["/admin/teams", "/admin/Teams"],
    ["/admin/teams", "/admin/teams/"],
  ])("disabled screens cannot hide equivalent ownership %s and %s", (first, second) => {
    expect(() => composeAdminFeatures({ context: { ...context, capabilities: { cms: false } }, features: [{
      key: "cms", screens: [{ path: first, load, capability: "cms" }, { path: second, load }],
    }] })).toThrow("Duplicate Admin route");
  });

  test.each([
    { screen: { path: "/settings", load }, error: "outside its mount" },
    { screen: { path: "/admin/cms" }, error: "exactly one" },
    { screen: { path: "/admin/cms", load, createRoute: () => ({ path: "/admin/cms" }) }, error: "exactly one" },
    { screen: { path: "/admin/cms", createRoute: () => ({ path: "/admin/other" }) }, error: "changed its declared path" },
    { screen: { path: "/admin/cms", createRoute: () => ({ path: "/admin/cms", children: [{ path: "/settings" }] }) }, error: "outside its parent" },
  ] satisfies { screen: AdminScreenContribution; error: string }[])("disabled screens retain $error refusal", ({ screen, error }) => {
    expect(() => composeAdminFeatures({ context: { ...context, capabilities: { cms: false } }, features: [{
      key: "cms", screens: [{ ...screen, capability: "cms" }],
    }] })).toThrow(error);
  });

  test("disabled nested routes are validated and materialized exactly once before selection", () => {
    const createRoute = vi.fn(() => ({ path: "/admin/cms/articles", children: [{ children: [{ path: "new" }] }] }));
    const disabled = { path: "/admin/cms/articles", createRoute, capability: "cms" } satisfies AdminScreenContribution;
    const disabledContext = { ...context, capabilities: { cms: false } };
    expect(composeAdminFeatures({ context: disabledContext, features: [{ key: "cms", screens: [disabled] }] })).toEqual([]);
    expect(createRoute).toHaveBeenCalledExactlyOnceWith(disabledContext);
    expect(() => composeAdminFeatures({ context: disabledContext, features: [{ key: "cms", screens: [
      disabled, { path: "/admin/cms/articles/new", load },
    ] }] })).toThrow("Duplicate Admin route");
    expect(createRoute).toHaveBeenCalledTimes(2);
  });
});
