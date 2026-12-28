import { afterEach, expect, test, vi } from "vitest";
import { adminLoaderArgs, adminRouteContext } from "../testing/route-context.fixture";
import type { AdminScreenModule } from "../composition/contracts";
import { loadAdminScreen } from "./route-data";

const context = adminRouteContext();
afterEach(() => context.queryClient.clear());

test("passes native identity, locale, parameters and repeated query values into a screen", async () => {
  const loadScreen = vi.fn<AdminScreenModule["loadScreen"]>().mockResolvedValue(<output>Current user</output>);
  const request = new Request("https://fixture.test/admin/users/user?q=first&q=second&page=3");
  const result = await loadAdminScreen({ context,
    screen: { path: "/admin/users/:userId", load: async () => ({ loadScreen }) },
    args: adminLoaderArgs({ request, pattern: "/admin/users/:userId", params: { userId: "user" } }),
  });
  expect(loadScreen).toHaveBeenCalledExactlyOnceWith({
    locale: context.locale, params: { locale: context.locale, userId: "user" }, actor: context.actor,
    searchParams: { q: ["first", "second"], page: "3" }, signal: expect.any(AbortSignal),
  });
  expect(result).toEqual(<output>Current user</output>);
});

test("disabled capabilities refuse before importing a feature", async () => {
  const load = vi.fn();
  await expect(loadAdminScreen({ context: { ...context, capabilities: { cms: false } },
    screen: { path: "/admin/cms", load, capability: "cms" },
    args: adminLoaderArgs({ request: new Request("https://fixture.test/admin/cms"), pattern: "/admin/cms" }),
  })).rejects.toMatchObject({ status: 404 });
  expect(load).not.toHaveBeenCalled();
});

test("cancelling while a module loads prevents its read from starting", async () => {
  const controller = new AbortController();
  const screenModule = Promise.withResolvers<AdminScreenModule>();
  const loadScreen = vi.fn();
  const pending = loadAdminScreen({ context,
    screen: { path: "/admin", load: () => screenModule.promise },
    args: adminLoaderArgs({ request: new Request("https://fixture.test/admin", { signal: controller.signal }), pattern: "/admin" }),
  });
  controller.abort();
  screenModule.resolve({ loadScreen });
  await expect(pending).rejects.toMatchObject({ name: "AbortError" });
  expect(loadScreen).not.toHaveBeenCalled();
});
