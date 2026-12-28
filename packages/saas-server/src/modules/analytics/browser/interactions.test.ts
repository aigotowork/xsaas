/** @aiPurpose Verify CTA allowlists and native activation guards without reading browser content. */
import { describe, expect, it } from "vitest";
import { DEFAULT_LOCALE } from "@xsaas/app/config/i18n/config.ts";
import type { AnalyticsPolicy } from "../contracts";
import { selectBrowserCta } from "./interactions";

const POLICY: AnalyticsPolicy = { locales: [DEFAULT_LOCALE], items: [], currencyMinorUnits: {}, pages: [] };
const ACTIVATION = {
  cta: "sign_up", placement: "hero", disabled: false, trusted: true, primary: true,
  prevented: false, nativeControl: true, locale: DEFAULT_LOCALE, policy: POLICY,
};

describe("declared CTA policy", () => {
  it("returns only the native contract fields for an enabled registered activation", () => {
    expect(selectBrowserCta(ACTIVATION)).toEqual({
      name: "cta_click", params: { cta_id: "sign_up", placement: "hero", app_locale: DEFAULT_LOCALE },
    });
  });

  it("drops unknown and missing marker values", () => {
    for (const cta of [null, "", "purchase", "person@example.test", "team_984"]) {
      expect(selectBrowserCta({ ...ACTIVATION, cta })).toBeNull();
    }
    expect(selectBrowserCta({ ...ACTIVATION, placement: "arbitrary" })).toBeNull();
    expect(selectBrowserCta({ ...ACTIVATION, placement: null })).toBeNull();
  });

  it("drops disabled, synthetic, canceled, non-primary and non-native activations", () => {
    for (const guard of [{ disabled: true }, { trusted: false }, { prevented: true }, { primary: false }, { nativeControl: false }]) {
      expect(selectBrowserCta({ ...ACTIVATION, ...guard })).toBeNull();
    }
  });

  it("does not copy arbitrary dataset, form values, text or href into the event", () => {
    const event = selectBrowserCta({
      ...ACTIVATION,
      ...{ value: "person@example.test", textContent: "Sensitive name", href: "/reset-password?token=private", dataset: { analyticsEmail: "person@example.test" } },
    });
    expect(event?.params).toEqual({ cta_id: "sign_up", placement: "hero", app_locale: DEFAULT_LOCALE });
  });
});
