/** @aiPurpose Pin CMS capability selection after removing the framework layout owner. */
import { QueryClient } from "@tanstack/react-query";
import { describe, expect, test } from "vitest";
import { DEFAULT_LOCALE } from "@xsaas/app/config/i18n/config.ts";
import { composeAdminFeatures } from "../../composition/compose";
import { cmsAdminFeature } from "../../composition/features";

describe("CMS selection", () => {
  test("disabled CMS contributes no page or navigation entry", () => {
    const queryClient = new QueryClient();
    const screens = composeAdminFeatures({ features: [cmsAdminFeature], context: {
      identity: "admin", actor: { userId: "admin" }, locale: DEFAULT_LOCALE, queryClient, capabilities: { cms: false },
    } });
    expect(screens).toEqual([]);
    queryClient.clear();
  });

  test("enabled CMS retains the overview, configured workspaces and navigation entries", () => {
    const queryClient = new QueryClient();
    const screens = composeAdminFeatures({ features: [cmsAdminFeature], context: {
      identity: "admin", actor: { userId: "admin" }, locale: DEFAULT_LOCALE, queryClient, capabilities: { cms: true },
    } });
    expect(screens.some((screen) => screen.path === "/admin/cms")).toBe(true);
    expect(screens.some((screen) => screen.navigation)).toBe(true);
    expect(screens.some((screen) => screen.createRoute)).toBe(true);
    queryClient.clear();
  });
});
