/** @aiPurpose Verify actual robots-parser user-agent groups and path matching semantics. */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { readSeoRobots, type SeoRobotsResult } from "./robots";

const text = readFileSync(new URL("./fixtures/robots.txt", import.meta.url), "utf8");

describe("readSeoRobots", () => {
  it.each([
    ["/private/secret", "OtherBot", false],
    ["/private/public", "OtherBot", true],
    ["/download.pdf", "OtherBot", false],
    ["/download.pdf?download=yes", "OtherBot", true],
    ["/equal", "OtherBot", true],
    ["/crawler/secret", "Googlebot/2.1", false],
    ["/crawler/public", "Googlebot", true],
    ["/crawler/public/extra", "Googlebot", false],
    ["/crawler/secret", "Bingbot", false],
    ["/private/secret", "Googlebot", true],
    ["/merged/secret", "GOOGLEBOT", false],
  ])("delegates permission for %s and %s", (path, userAgent, allowed) => {
    expect(readSeoRobots({ text, url: `https://fixture.example${path}`, userAgent })).toEqual({ allowed } satisfies SeoRobotsResult);
  });

  it("leaves unknown directives to the library and permits an empty file", () => {
    expect(readSeoRobots({ text: "", url: "https://fixture.example/", userAgent: "Bot" })).toEqual({ allowed: true });
    expect(readSeoRobots({ text: "Not-a-directive\nUser-agent: *\nDisallow: /private", url: "https://fixture.example/private", userAgent: "Bot" })).toEqual({ allowed: false });
  });

  it("returns unknown permission for invalid inputs or exceeded limits", () => {
    expect(readSeoRobots({ text, url: "not a URL", userAgent: "Bot" })).toMatchObject({ allowed: undefined, error: "invalid_robots_input" });
    expect(readSeoRobots({ text: " ".repeat(512_001), url: "https://fixture.example/", userAgent: "Bot" })).toMatchObject({ allowed: undefined, error: "robots_limit" });
  });
});
