import { describe, expect, test } from "vitest";

import { defineLocaleConfig } from "./config.ts";

const DESCRIPTORS = {
  fr: { intlLocale: "fr-FR", label: "Français", openGraphLocale: "fr_FR", direction: "ltr" },
  ar: { intlLocale: "ar", label: "العربية", openGraphLocale: "ar_AR", direction: "rtl" },
} as const;

describe("app-owned locale configuration", () => {
  test("a product chooses its own default, labels and formatting metadata", () => {
    const config = defineLocaleConfig({ locales: ["fr", "ar"], defaultLocale: "ar", descriptors: DESCRIPTORS, enabled: true });

    expect(config.enabledLocales).toEqual(["fr", "ar"]);
    expect(config.localeDetection).toBe(true);
    expect(config.labels).toEqual({ fr: DESCRIPTORS.fr.label, ar: DESCRIPTORS.ar.label });
    expect(config.getOpenGraphLocales("ar")).toEqual({ locale: DESCRIPTORS.ar.openGraphLocale, alternateLocale: [DESCRIPTORS.fr.openGraphLocale] });
    expect(config.isKnownLocale("en")).toBe(false);
    expect(config.isEnabledLocale(null)).toBe(false);
  });

  test("disabling negotiation retains the authored catalog while serving only the chosen default", () => {
    const config = defineLocaleConfig({ locales: ["fr", "ar"], defaultLocale: "ar", descriptors: DESCRIPTORS, enabled: false });

    expect(config.enabledLocales).toEqual(["ar"]);
    expect(config.localeDetection).toBe(false);
    expect(config.isKnownLocale("fr")).toBe(true);
    expect(config.isEnabledLocale("fr")).toBe(false);
    expect(config.isEnabledLocale("ar")).toBe(true);
    expect(config.getOpenGraphLocales("ar").alternateLocale).toEqual([]);
  });

  test("two products derive independent served sets from the same catalog", () => {
    const full = defineLocaleConfig({ locales: ["fr", "ar"], defaultLocale: "fr", descriptors: DESCRIPTORS, enabled: true });
    const single = defineLocaleConfig({ locales: ["fr", "ar"], defaultLocale: "ar", descriptors: DESCRIPTORS, enabled: false });

    expect(full.enabledLocales).toEqual(["fr", "ar"]);
    expect(single.enabledLocales).toEqual(["ar"]);
    expect(Object.isFrozen(full.enabledLocales)).toBe(true);
    expect(Object.isFrozen(single.enabledLocales)).toBe(true);
  });
});
