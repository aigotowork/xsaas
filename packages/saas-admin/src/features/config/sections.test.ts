import { describe, expect, test } from "vitest";

import { resolveConfigDiagnostics } from "@xsaas/app/config/resolve.ts";
import { configVariableSection } from "./sections";

describe("configuration variable section", () => {
  test("keeps Analytics deployment variables in integrations", () => {
    const analytics = resolveConfigDiagnostics({ environment: {} }).variables.filter(({ definition }) =>
      ["FEATURE_ANALYTICS_ENABLED", "GOOGLE_ANALYTICS_MEASUREMENT_ID", "GOOGLE_ANALYTICS_API_SECRET"].includes(definition.name),
    );

    expect(analytics).toHaveLength(3);
    expect(analytics.map(configVariableSection)).toEqual(["integrations", "integrations", "integrations"]);
  });

  test("keeps Better Auth and social provider settings together in integrations", () => {
    const auth = resolveConfigDiagnostics({ environment: {} }).variables.filter(({ definition }) =>
      ["auth", "github-auth", "oidc"].includes(definition.group),
    );
    expect(auth).toHaveLength(8);
    expect(auth.every((variable) => configVariableSection(variable) === "integrations")).toBe(true);
  });
});
