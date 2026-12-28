import { describe, expect, test } from "vitest";
import { createTranslator } from "use-intl/core";

import { loadCatalog } from "./message-catalogs";
import { DEFAULT_LOCALE } from "@xsaas/app/config/i18n/config.ts";
import { TEAM_PLAN_IDS } from "@xsaas/app/config/constants/plans.ts";
import { TEAM_ADDON_IDS } from "@xsaas/app/config/constants/addons.ts";

// Cross-catalog parity between locales is covered by messages.test.ts; this checks the
// plan catalog against the DEFAULT locale copy, exercising the same t.has()/t.raw()
// access pattern the billing plan cards use. Template-safe: derived from TEAM_PLAN_IDS,
// so renaming or adding a plan fails here until its planContent copy exists (or the
// downstream project deliberately drops this test to rely on the limits-only fallback).
const messages = await loadCatalog(DEFAULT_LOCALE);

const t = createTranslator({
  locale: DEFAULT_LOCALE,
  messages,
  namespace: "Client.Dashboard.Billing",
});

describe("plan marketing copy", () => {
  test.each(TEAM_PLAN_IDS)("plan %s has a description and feature bullets", (planId) => {
    expect(t.has(`planContent.${planId}.description`)).toBe(true);
    expect(t(`planContent.${planId}.description`).trim().length).toBeGreaterThan(0);

    expect(t.has(`planContent.${planId}.features`)).toBe(true);
    const features = t.raw(`planContent.${planId}.features`);
    expect(Array.isArray(features)).toBe(true);
    expect((features as string[]).length).toBeGreaterThan(0);
    for (const feature of features as string[]) {
      expect(typeof feature).toBe("string");
      expect(feature.trim().length).toBeGreaterThan(0);
    }
  });

  test("limit lines are localized with plural-aware placeholders", () => {
    expect(t("seatsFeature", { seats: 1 })).not.toContain("{");
    expect(t("seatsFeature", { seats: 10 })).not.toBe(t("seatsFeature", { seats: 1 }));
    expect(t("projectsFeature", { projects: 20 })).not.toContain("{");
  });
});

describe("add-on marketing copy", () => {
  // Descriptions are optional for add-ons (the card renders without one), but every
  // add-on the template ships should have copy in the default locale.
  test.each(TEAM_ADDON_IDS)("add-on %s has a description", (addonId) => {
    const content = messages.Client.Dashboard.Billing.addonContent;
    expect(content).toHaveProperty(addonId);
    const description = Object.entries(content).find(([key]) => key === addonId)?.[1].description;
    expect(description?.trim().length ?? 0).toBeGreaterThan(0);
  });

  test("grant lines are localized with plural-aware placeholders", () => {
    expect(t("addonSeatsGrant", { seats: 1 })).not.toContain("{");
    expect(t("addonSeatsGrant", { seats: 5 })).not.toBe(t("addonSeatsGrant", { seats: 1 }));
    expect(t("addonProjectsGrant", { projects: 10 })).not.toContain("{");
  });
});
