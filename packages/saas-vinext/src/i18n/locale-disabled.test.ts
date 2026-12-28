import { expect, test, vi } from "vitest";
import { DEFAULT_LOCALE } from "@xsaas/app/config/i18n/config.ts";

const { cookiesMock, headersMock, principalMock, loadStoredProviderMock, readStoredLocaleMock } = vi.hoisted(() => ({
  cookiesMock: vi.fn(),
  headersMock: vi.fn(),
  principalMock: vi.fn(),
  loadStoredProviderMock: vi.fn(),
  readStoredLocaleMock: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("@xsaas/app/config/i18n/config.ts", async (importOriginal) => ({
  ...await importOriginal<typeof import("@xsaas/app/config/i18n/config.ts")>(),
  LOCALE_DETECTION: false,
}));
vi.mock("next/headers", () => ({ cookies: cookiesMock, headers: headersMock }));
vi.mock("@xsaas/saas-server/runtime/operation/principal.ts", () => ({ getBearerPrincipal: principalMock }));
vi.mock("@xsaas/app/server/request-locale.ts", () => {
  loadStoredProviderMock();
  return { readStoredLocale: readStoredLocaleMock };
});

const { getUserLocale } = await import("./locale.ts");

test("disabled detection resolves the app default without request reads or loading stored identity preference", async () => {
  await expect(getUserLocale()).resolves.toBe(DEFAULT_LOCALE);
  expect(cookiesMock).not.toHaveBeenCalled();
  expect(headersMock).not.toHaveBeenCalled();
  expect(principalMock).not.toHaveBeenCalled();
  expect(loadStoredProviderMock).not.toHaveBeenCalled();
  expect(readStoredLocaleMock).not.toHaveBeenCalled();
});
