/** @aiPurpose Verify real final HTML semantics and bounded serializable SEO evidence. */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { parseSeoHtml } from "./html";

const url = "https://fixture.example/article";
const html = readFileSync(new URL("./fixtures/final-response.html", import.meta.url), "utf8");

describe("parseSeoHtml", () => {
  it("extracts actual nodes and metadata arriving after head while ignoring script pseudo tags", () => {
    const result = parseSeoHtml({ html, url });
    expect(result.titles).toEqual([{ value: "Real & complete", inHead: true }]);
    expect(result.descriptions).toEqual([{ value: "Actual description", inHead: true }, { value: "Streamed later description", inHead: false }]);
    expect(result.canonicals).toEqual([{ value: url, inHead: true }, { value: "https://fixture.example/later", inHead: false }]);
    expect(result.hreflangs).toHaveLength(2);
    expect(result.robots).toEqual([{ name: "robots", value: "index, follow", inHead: true }, { name: "googlebot", value: "noindex", inHead: true }]);
    expect(result.openGraph).toEqual([{ name: "og:title", value: "Shared title", inHead: true }]);
    expect(result.twitter).toContainEqual({ name: "twitter:title", value: "Streamed later title", inHead: false });
    expect(result.markdownAlternates).toEqual([{ value: "/article.md", inHead: true }]);
    expect(result.truncated).toBe(false);
  });

  it("retains JSON-LD graph references and parse failures without returning arbitrary objects", () => {
    const result = parseSeoHtml({ html, url });
    expect(result.jsonLd[0].valid).toBe(true);
    expect(result.jsonLd[0].properties).toContainEqual({ path: "/@graph/0/author/@id", value: "#author" });
    expect(result.jsonLd[0].properties).toContainEqual({ path: "/@graph/1/@type", value: "Person" });
    expect(result.jsonLd[1]).toMatchObject({ valid: false, error: "invalid_json_ld", inHead: false });
    expect(JSON.parse(JSON.stringify(result))).toEqual(result);
  });

  it("uses visible main text with inline boundaries and unique internal links", () => {
    const result = parseSeoHtml({ html, url });
    expect(result.mainTextSource).toBe("main");
    expect(result.mainText).toBe("Real article Visible & useful. InsideDuplicateOutside Email");
    expect(result.internalLinks).toEqual(["https://fixture.example/inside#part"]);
    expect(result.images).toEqual([{ src: "/share.png", alt: "Actual image", inHead: false }]);
  });

  it("resolves links using the first head base and retains raw canonical evidence", () => {
    const result = parseSeoHtml({ html: '<head><base href="/prefix/"><base href="/ignored/"><link rel="canonical" href="relative"></head><body><a href="child">Child</a></body>', url });
    expect(result.internalLinks).toEqual(["https://fixture.example/prefix/child"]);
    expect(result.canonicals[0].value).toBe("relative");
    expect(result.mainTextSource).toBe("body");
  });

  it("keeps empty and repeated SEO declarations as evidence", () => {
    const result = parseSeoHtml({ html: '<head><title></title><meta name="description" content=""><meta name="description"><link rel="canonical"><link rel="alternate" hreflang="" href=""></head>', url });
    expect(result.titles).toEqual([{ value: "", inHead: true }]);
    expect(result.descriptions).toEqual([{ value: "", inHead: true }, { value: "", inHead: true }]);
    expect(result.canonicals).toEqual([{ value: "", inHead: true }]);
    expect(result.hreflangs).toEqual([{ language: "", href: "", inHead: true }]);
  });

  it("bounds field count, link count, text excerpts and JSON-LD depth", () => {
    const crowded = `${'<meta name="description" content="duplicate">'.repeat(250)}<main>${"x".repeat(20_000)}${Array.from({ length: 120 }, (_, index) => `<a href="/item/${index}">item</a>`).join("")}</main>`;
    const result = parseSeoHtml({ html: crowded, url });
    expect(result.descriptions).toHaveLength(200);
    expect(result.internalLinks).toHaveLength(100);
    expect(result.mainText.length).toBeLessThanOrEqual(16_384);
    expect(result.truncated).toBe(true);
    const deep = parseSeoHtml({ html: `<script type="application/ld+json">${'[{"nested":'.repeat(70)}null${"}]".repeat(70)}</script>`, url });
    expect(deep.jsonLd[0]).toMatchObject({ valid: true, truncated: true });
    const large = parseSeoHtml({ html: `<script type="application/ld+json">${JSON.stringify({ name: "x".repeat(70_000) })}</script>`, url });
    expect(large.jsonLd[0]).toMatchObject({ valid: false, truncated: true, error: "json_ld_limit" });
  });

  it("rejects oversized bodies and invalid URLs without claiming missing metadata", () => {
    expect(parseSeoHtml({ html: " ".repeat(2 * 1024 * 1024 + 1), url })).toMatchObject({ truncated: true, error: "html_limit" });
    expect(parseSeoHtml({ html, url: "invalid" }).error).toBe("invalid_url");
  });
});
