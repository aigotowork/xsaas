import { afterEach, describe, expect, test, vi } from "vitest";
import { parseSiteUrl } from "@xsaas/saas-server/modules/configuration/policy/site-origin.ts";

import { getSiteUrl } from "../site.ts";
import application from "../../package.json";

afterEach(() => vi.unstubAllEnvs());

describe("site origin", () => {
  test("normalizes an explicit origin and keeps branding fallback caller-owned", () => {
    vi.stubEnv("NEXT_PUBLIC_SITE_URL", " https://fork.example.com/ ");
    expect(getSiteUrl("https://production.example.com")).toBe("https://fork.example.com");
    vi.stubEnv("NEXT_PUBLIC_SITE_URL", " ");
    vi.stubEnv("NODE_ENV", "production");
    expect(getSiteUrl("https://production.example.com")).toBe("https://production.example.com");
    vi.stubEnv("NODE_ENV", "development");
    expect(getSiteUrl("https://production.example.com")).toBe(`http://localhost:${application.xsaas.ports.host}`);
  });

  test.each(["javascript:alert(1)", "https://user:private@example.com", "https://example.com/path", "https://example.com?query=1", "https://example.com/#fragment", "https://" + "a".repeat(3000)])("rejects invalid site origin %s", (value) => {
    expect(parseSiteUrl(value)).toBeUndefined();
  });
});
