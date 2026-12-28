/** @aiPurpose Verify collection filter restoration and reject unrelated CMS editor return destinations. */
import { describe, expect, it } from "vitest";
import { cmsEditorReturnTo } from "./cms-editor-navigation";

describe("CMS editor return navigation", () => {
  const collection = "custom-collection";
  const base = `/admin/cms/${collection}`;

  it("preserves the current collection's complete filter query", () => {
    const value = `${base}?status=draft&page=3&pageSize=50`;
    expect(cmsEditorReturnTo({ collection, value })).toBe(value);
  });

  it.each([undefined, [], "https://example.org", "//example.org", "/admin/cms/another", `${base}/entry`, `${base}?q=a#fragment`, `${base}?q=a\\b`, `${base}?q=a\nb`, `${base}?q=${"a".repeat(8_192)}`])("falls back for an unsafe or unrelated destination %s", (value) => {
    expect(cmsEditorReturnTo({ collection, value })).toBe(base);
  });
});
