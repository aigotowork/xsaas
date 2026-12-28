import { afterEach, expect, test, vi } from "vitest";
import { ENABLED_LOCALES } from "@xsaas/app/config/i18n/config.ts";
import { adminRouteContext } from "../testing/route-context.fixture";
import { readAdminRoute } from "./route-query";

const context = adminRouteContext();
afterEach(() => context.queryClient.clear());

function request(signal?: AbortSignal) {
  return new Request("https://fixture.test/admin", { signal });
}

test("refuses an already cancelled navigation before calling HTTP", async () => {
  const controller = new AbortController();
  controller.abort();
  const read = vi.fn();
  await expect(readAdminRoute({ context, key: ["users"], request: request(controller.signal), read })).rejects.toMatchObject({ name: "AbortError" });
  expect(read).not.toHaveBeenCalled();
});

test("aborted navigation cannot cache a late result even if the transport ignores its signal", async () => {
  const controller = new AbortController();
  const started = Promise.withResolvers<AbortSignal>();
  const delayed = Promise.withResolvers<Date>();
  const pending = readAdminRoute({ context, key: ["users"], request: request(controller.signal), read: (signal) => {
    started.resolve(signal);
    return delayed.promise;
  } });
  const signal = await started.promise;
  controller.abort();
  expect(signal.aborted).toBe(true);
  delayed.resolve(new Date());
  await expect(pending).rejects.toMatchObject({ name: "AbortError" });
  expect(context.queryClient.getQueryData(["admin", context.identity, context.locale, "users"])).toBeUndefined();
});

test("a newer navigation cancels the earlier same-key read and commits only its own result", async () => {
  const started = Promise.withResolvers<AbortSignal>();
  const delayed = Promise.withResolvers<string>();
  const previous = readAdminRoute({ context, key: ["users"], request: request(), read: (signal) => {
    started.resolve(signal);
    return delayed.promise;
  } });
  const oldOutcome = previous.catch((error: unknown) => error);
  const signal = await started.promise;
  const current = readAdminRoute({ context, key: ["users"], request: request(), read: async () => "current" });
  expect(await current).toBe("current");
  expect(signal.aborted).toBe(true);
  delayed.resolve("obsolete");
  expect(await oldOutcome).toBeInstanceOf(Error);
  expect(context.queryClient.getQueryData(["admin", context.identity, context.locale, "users"])).toBe("current");
});

test("native values stay separate across identities and locales", async () => {
  const native = { createdAt: new Date(), ids: new Set(["one"]), records: new Map([["id", "native"]]) };
  const other = { ...context, identity: "another-session" };
  await readAdminRoute({ context, key: ["detail"], request: request(), read: async () => native });
  await readAdminRoute({ context: other, key: ["detail"], request: request(), read: async () => "other" });
  expect(context.queryClient.getQueryData(["admin", context.identity, context.locale, "detail"])).toEqual(native);
  expect(context.queryClient.getQueryData(["admin", other.identity, other.locale, "detail"])).toBe("other");
  const anotherLocale = ENABLED_LOCALES.find((locale) => locale !== context.locale);
  if (anotherLocale) {
    await readAdminRoute({ context: { ...context, locale: anotherLocale }, key: ["detail"], request: request(), read: async () => "localized" });
    expect(context.queryClient.getQueryData(["admin", context.identity, anotherLocale, "detail"])).toBe("localized");
    expect(context.queryClient.getQueryData(["admin", context.identity, context.locale, "detail"])).toEqual(native);
  }
});

test("a refused read is not retried", async () => {
  const refusal = { code: "FORBIDDEN" };
  const read = vi.fn().mockRejectedValue(refusal);
  await expect(readAdminRoute({ context, key: ["users"], request: request(), read })).rejects.toBe(refusal);
  expect(read).toHaveBeenCalledOnce();
});
