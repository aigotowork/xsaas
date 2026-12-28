/** @aiPurpose Verify strict complete XML, namespace, hostile-input and truncation semantics. */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { parseSeoSitemap, type SeoSitemapResult } from "./sitemap";

const xml = readFileSync(new URL("./fixtures/sitemap.xml", import.meta.url), "utf8");
const open = '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">';

describe("parseSeoSitemap", () => {
  it("reads namespace-qualified URLs, entities, CDATA, dates and XHTML alternates in order", () => {
    const result = parseSeoSitemap({ xml, maxEntries: 200 });
    expect(result).toMatchObject({ valid: true, kind: "urlset", totalParsed: 3, truncated: false });
    expect(result.entries[0]).toEqual({ loc: "https://fixture.example/article?a=1&b=2", lastmod: "2026-10-31T12:00:00Z", alternates: [{ language: "en", url: "https://fixture.example/article" }, { language: "zh-CN", url: "https://fixture.example/zh/article" }] });
    expect(result.entries[1].loc).toBe(result.entries[0].loc);
  });

  it("keeps exact totals and validates the entire document after the detail limit", () => {
    expect(parseSeoSitemap({ xml, maxEntries: 1 })).toMatchObject({ valid: true, totalParsed: 3, truncated: true, entries: [expect.anything()] });
    expect(parseSeoSitemap({ xml, maxEntries: 0 })).toMatchObject({ valid: true, totalParsed: 3, truncated: true, entries: [] });
    expect(parseSeoSitemap({ xml: xml.replace("</sm:urlset>", "<sm:url><sm:loc>broken</sm:url></sm:urlset>"), maxEntries: 1 })).toMatchObject({ valid: false, totalParsed: 3, truncated: true, error: "invalid_xml" });
  });

  it.each([
    ["missing namespace", "<urlset><url><loc>https://fixture.example</loc></url></urlset>"],
    ["wrong root namespace", '<urlset xmlns="https://wrong.example"/>'],
    ["wrong loc namespace", `${open}<url><loc xmlns="">https://fixture.example</loc></url></urlset>`],
    ["missing loc", `${open}<url/></urlset>`],
    ["duplicate loc field", `${open}<url><loc>a</loc><loc>b</loc></url></urlset>`],
    ["nested field", `${open}<url><loc><nested>a</nested></loc></url></urlset>`],
    ["malformed attribute", `${open}<url attribute=no><loc>a</loc></url></urlset>`],
    ["unknown entity", `${open}<url><loc>&unknown;</loc></url></urlset>`],
    ["second root", `${open}</urlset>${open}</urlset>`],
    ["empty body", ""],
    ["bad suffix", `${open}</urlset>not-xml`],
  ])("rejects %s", (_, body) => {
    expect(parseSeoSitemap({ xml: body, maxEntries: 200 }).valid).toBe(false);
  });

  it.each([
    '<!DOCTYPE urlset SYSTEM "https://attacker.example/external.dtd">',
    '<!DOCTYPE urlset [<!ENTITY xxe SYSTEM "file:///etc/passwd">]>',
    '<!DOCTYPE urlset [<!ENTITY nested "expansion">]>',
  ])("rejects DTDs before processing any entity declaration", (doctype) => {
    expect(parseSeoSitemap({ xml: `${doctype}${open}<url><loc>a</loc></url></urlset>`, maxEntries: 200 })).toMatchObject({ valid: false, error: "forbidden_doctype" });
  });

  it("reports a sitemap index as explicitly unsupported", () => {
    const body = '<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><sitemap><loc>https://fixture.example/child.xml</loc></sitemap></sitemapindex>';
    expect(parseSeoSitemap({ xml: body, maxEntries: 200 })).toEqual({ valid: false, kind: "sitemapindex", totalParsed: 0, entries: [], truncated: false, error: "unsupported_sitemap_index" } satisfies SeoSitemapResult);
    expect(parseSeoSitemap({ xml: body.slice(0, -1), maxEntries: 200 }).error).toBe("invalid_xml");
  });

  it("enforces independent nesting, text and input budgets", () => {
    expect(parseSeoSitemap({ xml: `${open}<url><loc>${"x".repeat(8193)}</loc></url></urlset>`, maxEntries: 1 }).error).toBe("xml_field_limit");
    const deep = `${open}<url><loc>a</loc><e:x xmlns:e="https://extension.example">${"<e:x>".repeat(70)}${"</e:x>".repeat(71)}</url></urlset>`;
    expect(parseSeoSitemap({ xml: deep, maxEntries: 1 })).toMatchObject({ valid: false, truncated: true, error: "xml_depth_limit" });
    expect(parseSeoSitemap({ xml, maxEntries: -1 }).error).toBe("invalid_max_entries");
    expect(parseSeoSitemap({ xml: " ".repeat(10 * 1024 * 1024 + 1), maxEntries: 1 }).error).toBe("xml_limit");
  });
});
