import { beforeEach, describe, expect, test, vi } from "vitest";

import { call } from "@orpc/server";
import type { z } from "@xsaas/saas-server/contracts/validation.ts";
import { setUserLocaleSchema } from "@xsaas/saas-server/modules/identity/schemas/locale.schema.ts";
import { getDB } from "@xsaas/saas-cloudflare/database/index.ts";
import { createAccountLocalePreference } from "@xsaas/saas-server/modules/account/locale.ts";
import { createAccountProfileRepo } from "@xsaas/saas-server/modules/account/repository/profile/index.ts";

import { DEFAULT_LOCALE, ENABLED_LOCALES } from "@xsaas/app/config/i18n/config.ts";

vi.mock("server-only", () => ({}));

const {
  getCurrentSessionMock,
  authorizeMock,
  whereMock,
  setMock,
  updateMock,
  getDBMock,
} = vi.hoisted(() => {
  const whereMock = vi.fn(async () => undefined);
  const setMock = vi.fn(() => ({ where: whereMock }));
  const updateMock = vi.fn(() => ({ set: setMock }));

  return {
    getCurrentSessionMock: vi.fn(),
    authorizeMock: vi.fn(async () => null),
    whereMock,
    setMock,
    updateMock,
    getDBMock: vi.fn(() => ({ update: updateMock })),
  };
});

vi.mock("@xsaas/saas-server/composition/identity/current-session.ts", () => ({
  getCurrentSession: getCurrentSessionMock,
}));

vi.mock("@xsaas/saas-cloudflare/runtime/with-rate-limit.ts", () => ({
  RATE_LIMITS: {}, consumeRateLimit: vi.fn(),
}));

vi.mock("@xsaas/saas-cloudflare/database/index.ts", () => ({
  getDB: getDBMock,
}));

const { preferencesRouter } = await import("@xsaas/saas-server/runtime/http/browser/operations/preferences.ts");
const account = {
  profile: createAccountLocalePreference({
    access: { getCurrentSession: getCurrentSessionMock },
    repo: {
      setUserLocale: (input) => createAccountProfileRepo({ db: getDB() }).setUserLocale(input),
    },
  }),
};
function setUserLocale(input: z.input<typeof setUserLocaleSchema>) {
  return call(preferencesRouter.setUserLocale, input, { context: { account, operation: {
    authorize: authorizeMock,
    getLocale: async () => DEFAULT_LOCALE,
    getAnalyticsAttribution: async () => ({ sourceSurface: "web", contextId: null }),
  } } });
}

// A served locale, derived from the enabled list, so this stays correct whether i18n is on or off
// and if downstream projects change the locale set.
const supportedLocale = ENABLED_LOCALES[ENABLED_LOCALES.length - 1];
const unsupportedLocale = "zz";

beforeEach(() => {
  vi.clearAllMocks();
  getCurrentSessionMock.mockResolvedValue(null);
});

describe("setUserLocale", () => {
  // `getUserLocale` reads the cookie first, so a stale session snapshot cannot outrank the new
  // choice; the row is what the next sign-in reads. No session refresh is needed.
  test("persists preferredLocale for a signed-in user without a session refresh", async () => {
    getCurrentSessionMock.mockResolvedValue({ user: { id: "user-1" } });

    const result = await setUserLocale({ locale: supportedLocale });

    expect(result).toEqual({ success: true });
    expect(updateMock).toHaveBeenCalledOnce();
    expect(setMock).toHaveBeenCalledWith({ preferredLocale: supportedLocale });
    expect(whereMock).toHaveBeenCalledOnce();
    expect(authorizeMock).toHaveBeenCalledOnce();
  });

  test("succeeds without a DB write for an anonymous visitor", async () => {
    const result = await setUserLocale({ locale: supportedLocale });

    expect(result).toEqual({ success: true });
    expect(getDBMock).not.toHaveBeenCalled();
    expect(authorizeMock).toHaveBeenCalledOnce();
  });

  test("does not report a signed-in preference as saved when storage fails", async () => {
    getCurrentSessionMock.mockResolvedValue({ user: { id: "user-1" } });
    whereMock.mockRejectedValueOnce(new Error("preference storage unavailable"));

    await expect(setUserLocale({ locale: supportedLocale })).rejects.toThrow("preference storage unavailable");
    expect(updateMock).toHaveBeenCalledOnce();
    expect(whereMock).toHaveBeenCalledOnce();
  });

  test("rejects an unsupported locale before reading the session or DB", async () => {
    getCurrentSessionMock.mockResolvedValue({ user: { id: "user-1" } });

    // @ts-expect-error an unsupported locale exercises the schema guard
    const result = setUserLocale({ locale: unsupportedLocale });

    await expect(result).rejects.toMatchObject({ code: "BAD_REQUEST" });
    expect(getCurrentSessionMock).not.toHaveBeenCalled();
    expect(getDBMock).not.toHaveBeenCalled();
  });
});
