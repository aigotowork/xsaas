import { describe, expect, test } from "vitest";

import { isAnalyticsMeasurementId, isAnalyticsPropertyId } from "../analytics";
import { CONFIG_VARIABLE_DEFINITIONS } from "../definitions";
import { projectAnalyticsSummary, projectPublicConfig } from "../public";
import { resolveConfig, resolveConfigDiagnostics } from "../resolve";

const INPUT = {
  FEATURE_ANALYTICS_ENABLED: "true",
  GOOGLE_ANALYTICS_MEASUREMENT_ID: "G-SYNTHETIC1",
  GOOGLE_ANALYTICS_API_SECRET: "synthetic-private-mp-secret",
};

describe("analytics deployment configuration", () => {
  test.each([undefined, "", "false", "TRUE", "yes"])("stays off unless explicitly enabled: %s", (value) => {
    const config = resolveConfig({ environment: { ...INPUT, FEATURE_ANALYTICS_ENABLED: value } });
    expect(projectAnalyticsSummary({ config })).toMatchObject({ enabled: false, browserEnabled: false, serverEnabled: false, state: "off" });
    expect(projectPublicConfig({ config }).analytics.enabled).toBe(false);
  });

  test("a Property reporting link never activates collection", () => {
    const config = resolveConfig({ environment: { GOOGLE_ANALYTICS_PROPERTY_ID: "123456789" } });
    expect(config.analytics.state).toBe("off");
    expect(projectPublicConfig({ config }).analytics).toEqual({ enabled: false, state: "off", measurementId: null });
    expect(isAnalyticsPropertyId("123456789")).toBe(true);
    for (const value of ["G-SYNTHETIC1", "123\n", "1".repeat(21), "", undefined]) {
      expect(isAnalyticsPropertyId(value)).toBe(false);
    }
    const invalid = resolveConfig({ environment: { GOOGLE_ANALYTICS_PROPERTY_ID: "G-SYNTHETIC1" } });
    expect(invalid.resources.analyticsPropertyId).toBeUndefined();
    expect(invalid.issues).toContainEqual({ key: "GOOGLE_ANALYTICS_PROPERTY_ID", reason: "invalid", message: "invalid_value" });
  });

  test("reports incomplete configuration without preventing browser-only collection", () => {
    const config = resolveConfig({ environment: { ...INPUT, GOOGLE_ANALYTICS_API_SECRET: undefined } });
    expect(projectAnalyticsSummary({ config })).toEqual({ enabled: true, browserEnabled: true, serverEnabled: false, state: "incomplete", missingKeys: ["GOOGLE_ANALYTICS_API_SECRET"] });
    expect(projectPublicConfig({ config }).analytics).toEqual({ enabled: true, state: "incomplete", measurementId: INPUT.GOOGLE_ANALYTICS_MEASUREMENT_ID });
  });

  test.each([undefined, "123456789", "G-bad", "https://tag.example.test", "G-ABCD?secret=x", `G-${"A".repeat(33)}`])("invalid destination fails both paths closed: %s", (value) => {
    const config = resolveConfig({ environment: { ...INPUT, GOOGLE_ANALYTICS_MEASUREMENT_ID: value } });
    expect(config.analytics).toMatchObject({ enabled: true, browserEnabled: false, serverEnabled: false, state: "incomplete", measurementId: undefined, missingKeys: ["GOOGLE_ANALYTICS_MEASUREMENT_ID"] });
    expect(projectPublicConfig({ config }).analytics.enabled).toBe(false);
  });

  test("configured-to-attempt means configured input, without a delivery assertion", () => {
    const config = resolveConfig({ environment: Object.fromEntries(Object.entries(INPUT).map(([name, value]) => [name, ` ${value} `])) });
    expect(config.analytics).toMatchObject({ enabled: true, browserEnabled: true, serverEnabled: true, state: "configured-to-attempt", missingKeys: [] });
    expect(config.analytics.apiSecret).toBe(INPUT.GOOGLE_ANALYTICS_API_SECRET);
    expect(config.issues).toEqual([]);
  });

  test("public and administrative projections never include the MP secret", () => {
    const config = resolveConfig({ environment: INPUT });
    expect(Object.keys(projectPublicConfig({ config }).analytics).sort()).toEqual(["enabled", "measurementId", "state"]);
    const summary = projectAnalyticsSummary({ config });
    expect(Object.keys(summary).sort()).toEqual(["browserEnabled", "enabled", "missingKeys", "serverEnabled", "state"]);
    for (const value of [projectPublicConfig({ config }), summary, resolveConfigDiagnostics({ environment: INPUT }), config.issues]) {
      expect(JSON.stringify(value)).not.toContain(INPUT.GOOGLE_ANALYTICS_API_SECRET);
    }
    expect(JSON.stringify(summary)).not.toContain(INPUT.GOOGLE_ANALYTICS_MEASUREMENT_ID);
  });

  test("secret metadata limits deployment targets and never opts into setup sync", () => {
    const definition = CONFIG_VARIABLE_DEFINITIONS.find(({ name }) => name === "GOOGLE_ANALYTICS_API_SECRET");
    expect(definition).toMatchObject({ sensitive: true, destinations: ["local", "worker-secret"], setupSync: false });
  });

  test("oversized secrets fail server readiness without leaking their value", () => {
    const config = resolveConfig({ environment: { ...INPUT, GOOGLE_ANALYTICS_API_SECRET: "private-sentinel".repeat(400) } });
    expect(config.analytics).toMatchObject({ browserEnabled: true, serverEnabled: false, state: "incomplete", apiSecret: undefined });
    expect(JSON.stringify(config.issues)).not.toContain("private-sentinel");
  });

  test.each(["G-ABCD", "G-EXAMPLE123", `G-${"A".repeat(32)}`])("browser and server share the Measurement ID validator: %s", (value) => {
    expect(isAnalyticsMeasurementId(value)).toBe(true);
    expect(isAnalyticsMeasurementId(value.toLowerCase())).toBe(false);
    expect(isAnalyticsMeasurementId({ value })).toBe(false);
  });
});
