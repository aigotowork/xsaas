/** @aiPurpose Validate complete sitemap XML with namespace-aware bounded SAX events. */
import { SaxesParser, type SaxesTagNS } from "saxes";

const SITEMAP_NAMESPACE = "http://www.sitemaps.org/schemas/sitemap/0.9";
const XHTML_NAMESPACE = "http://www.w3.org/1999/xhtml";
const MAX_XML_CHARS = 10 * 1024 * 1024;
const MAX_EVENTS = 1_000_000;
const MAX_DEPTH = 64;
const MAX_TEXT_CHARS = 10 * 1024 * 1024;
const MAX_FIELD_CHARS = 8192;
const MAX_ENTRIES = 50_000;
const MAX_ALTERNATES = 100;
const CHUNK_CHARS = 16_384;

/**
 * @aiPurpose Validate namespace and sitemap structure while retaining bounded ordered entry details.
 * @aiUsage Check valid/kind/error; totalParsed counts complete url entries even after details truncate.
 */
export function parseSeoSitemap({ xml, maxEntries }: { xml: string; maxEntries: number }): SeoSitemapResult {
  const result: SeoSitemapResult = { valid: false, entries: [], totalParsed: 0, truncated: false, kind: "unknown" };
  if (!Number.isInteger(maxEntries) || maxEntries < 0 || maxEntries > MAX_ENTRIES) {
    return { ...result, error: "invalid_max_entries" };
  }
  if (xml.length > MAX_XML_CHARS) {
    return { ...result, truncated: true, error: "xml_limit" };
  }
  const parser = new SaxesParser({ xmlns: true });
  const stack: XmlFrame[] = [];
  let entry: SeoParsedSitemapEntry | undefined;
  let sawLoc = false;
  let sawLastmod = false;
  let events = 0;
  let textChars = 0;
  let failure = "invalid_xml";

  function fail(code: string): never {
    failure = code;
    throw new Error(code);
  }
  function event(): void {
    events++;
    if (events > MAX_EVENTS) {
      fail("xml_event_limit");
    }
  }
  function text(value: string): void {
    event();
    textChars += value.length;
    if (textChars > MAX_TEXT_CHARS) {
      fail("xml_text_limit");
    }
    const frame = stack.at(-1);
    if (frame?.capture) {
      if (frame.text.length + value.length > MAX_FIELD_CHARS) {
        fail("xml_field_limit");
      }
      frame.text += value;
    } else if (result.kind === "urlset" && frame?.sitemap && value.trim()) {
      fail("unexpected_sitemap_text");
    }
  }
  parser.on("error", () => fail("invalid_xml"));
  parser.on("doctype", () => fail("forbidden_doctype"));
  parser.on("comment", event);
  parser.on("processinginstruction", event);
  parser.on("attribute", event);
  parser.on("text", text);
  parser.on("cdata", text);
  parser.on("opentag", (tag) => {
    event();
    const depth = stack.length;
    if (depth >= MAX_DEPTH) {
      fail("xml_depth_limit");
    }
    const sitemap = tag.uri === SITEMAP_NAMESPACE;
    const parent = stack.at(-1);
    if (parent?.capture) {
      fail("nested_sitemap_field");
    }
    if (depth === 0) {
      if (!sitemap || !["urlset", "sitemapindex"].includes(tag.local)) {
        fail("invalid_sitemap_root");
      }
      result.kind = tag.local === "urlset" ? "urlset" : "sitemapindex";
    } else if (result.kind === "urlset") {
      openUrlsetTag({ tag, depth, sitemap });
    }
    stack.push({ local: tag.local, sitemap, capture: result.kind === "urlset" && depth === 2 && sitemap, text: "" });
  });

  function openUrlsetTag({ tag, depth, sitemap }: { tag: SaxesTagNS; depth: number; sitemap: boolean }): void {
    if (depth === 1) {
      if (!sitemap || tag.local !== "url") {
        fail("invalid_sitemap_entry");
      }
      entry = { loc: "", alternates: [] };
      sawLoc = false;
      sawLastmod = false;
    } else if (depth === 2 && sitemap) {
      openSitemapField(tag.local);
    } else if (sitemap) {
      fail("invalid_sitemap_structure");
    }
    if (depth === 2 && tag.uri === XHTML_NAMESPACE && tag.local === "link") {
      readAlternate({ tag, entry, result, fail });
    }
    if (depth === 2 && !sitemap && !tag.uri) {
      fail("invalid_sitemap_namespace");
    }
  }

  function openSitemapField(local: string): void {
    if (!["loc", "lastmod", "changefreq", "priority"].includes(local)) {
      fail("invalid_sitemap_field");
    }
    if (local === "loc") {
      if (sawLoc) {
        fail("duplicate_loc");
      }
      sawLoc = true;
    }
    if (local === "lastmod") {
      if (sawLastmod) {
        fail("duplicate_lastmod");
      }
      sawLastmod = true;
    }
  }
  parser.on("closetag", () => {
    event();
    const frame = stack.pop();
    if (result.kind !== "urlset" || !frame) {
      return;
    }
    if (stack.length === 2 && frame.capture && entry) {
      if (frame.local === "loc") {
        entry.loc = frame.text.trim();
      } else if (frame.local === "lastmod") {
        entry.lastmod = frame.text.trim();
      }
    }
    if (stack.length === 1 && frame.sitemap && frame.local === "url") {
      if (!entry || !sawLoc || !entry.loc) {
        fail("missing_loc");
      }
      result.totalParsed++;
      if (result.entries.length < maxEntries) {
        result.entries.push(entry);
      } else {
        result.truncated = true;
      }
      entry = undefined;
    }
  });
  try {
    for (let offset = 0; offset < xml.length; offset += CHUNK_CHARS) {
      parser.write(xml.slice(offset, offset + CHUNK_CHARS));
    }
    parser.close();
  } catch {
    result.truncated ||= failure.endsWith("_limit");
    return { ...result, error: failure };
  }
  if (result.kind === "sitemapindex") {
    return { ...result, error: "unsupported_sitemap_index" };
  }
  return { ...result, valid: true };
}

function readAlternate({ tag, entry, result, fail }: { tag: SaxesTagNS; entry: SeoParsedSitemapEntry | undefined; result: SeoSitemapResult; fail: (code: string) => never }): void {
  const rel = xmlAttribute({ tag, name: "rel" });
  const href = xmlAttribute({ tag, name: "href" });
  const language = xmlAttribute({ tag, name: "hreflang" });
  if (rel !== "alternate" || !href || !language) {
    fail("invalid_sitemap_alternate");
  }
  if (href.length > MAX_FIELD_CHARS || language.length > MAX_FIELD_CHARS) {
    fail("xml_field_limit");
  }
  if (entry && entry.alternates.length < MAX_ALTERNATES) {
    entry.alternates.push({ language, url: href });
  } else {
    result.truncated = true;
  }
}

function xmlAttribute({ tag, name }: { tag: SaxesTagNS; name: string }): string {
  const attribute = tag.attributes[name];
  return attribute?.uri === "" ? attribute.value : "";
}

export interface SeoSitemapResult {
  valid: boolean;
  entries: SeoParsedSitemapEntry[];
  totalParsed: number;
  truncated: boolean;
  kind: "urlset" | "sitemapindex" | "unknown";
  error?: string;
}

interface SeoParsedSitemapEntry {
  loc: string;
  lastmod?: string;
  alternates: { language: string; url: string }[];
}

interface XmlFrame { local: string; sitemap: boolean; capture: boolean; text: string }
