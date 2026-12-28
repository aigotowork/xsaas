import { beforeEach, describe, expect, test, vi } from "vitest";
import { ENABLED_LOCALES } from "@xsaas/app/config/i18n/config.ts";

const { getCurrentSessionMock } = vi.hoisted(() => ({ getCurrentSessionMock: vi.fn() }));

vi.mock("server-only", () => ({}));
vi.mock("@xsaas/saas-server/composition/identity/current-session.ts", () => ({ getCurrentSession: getCurrentSessionMock }));

// Starter's actual selected composition projects the trusted native account preference.
const { readStoredLocale } = await import("@xsaas/app/server/request-locale.ts");

beforeEach(() => {
  getCurrentSessionMock.mockReset();
});

describe("selected Starter stored locale reader", () => {
  test.each(ENABLED_LOCALES)("projects the native session's stored %s preference", async (locale) => {
    getCurrentSessionMock.mockResolvedValue({ user: { preferredLocale: locale } });

    await expect(readStoredLocale()).resolves.toBe(locale);
    expect(getCurrentSessionMock).toHaveBeenCalledOnce();
  });

  test("returns no preference for an anonymous account or an unset account preference", async () => {
    getCurrentSessionMock.mockResolvedValueOnce(null).mockResolvedValueOnce({ user: { preferredLocale: null } });

    await expect(readStoredLocale()).resolves.toBeNull();
    await expect(readStoredLocale()).resolves.toBeNull();
  });

  test("does not retain a previous request's account preference", async () => {
    getCurrentSessionMock.mockResolvedValueOnce({ user: { preferredLocale: ENABLED_LOCALES[0] } }).mockResolvedValueOnce(null);

    await expect(readStoredLocale()).resolves.toBe(ENABLED_LOCALES[0]);
    await expect(readStoredLocale()).resolves.toBeNull();
    expect(getCurrentSessionMock).toHaveBeenCalledTimes(2);
  });

  test("preserves native session read failures", async () => {
    const failure = new Error("Native session unavailable");
    getCurrentSessionMock.mockRejectedValue(failure);

    await expect(readStoredLocale()).rejects.toBe(failure);
  });
});
