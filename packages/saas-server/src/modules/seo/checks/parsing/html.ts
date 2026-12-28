/** @aiPurpose Extract bounded SEO evidence from actual HTML nodes without executing scripts. */
import type { Element, Nodes, Root } from "hast";
import rehypeParse from "rehype-parse";
import { unified } from "unified";

const MAX_HTML_CHARS = 2 * 1024 * 1024;
const MAX_NODES = 100_000;
const MAX_FIELDS = 200;
const MAX_LINKS = 100;
const MAX_FIELD_CHARS = 4096;
const MAX_MAIN_CHARS = 16_384;
const MAX_JSON_CHARS = 65_536;
const MAX_JSON_DEPTH = 64;
const BLOCK_TAGS = new Set(["address", "article", "aside", "blockquote", "br", "div", "footer", "h1", "h2", "h3", "h4", "h5", "h6", "header", "hr", "li", "main", "nav", "p", "section", "td", "tr"]);
const NON_VISIBLE_TAGS = new Set(["head", "script", "style", "template", "noscript", "svg", "math"]);
const processor = unified().use(rehypeParse);

/**
 * @aiPurpose Parse complete raw HTML into serializable SEO evidence and visible text excerpts.
 * @aiUsage Pass the final response URL and complete body; inspect truncated/error before asserting absence.
 */
export function parseSeoHtml({ html, url }: { html: string; url: string }): SeoHtmlResult {
  const result: SeoHtmlResult = {
    titles: [], descriptions: [], canonicals: [], hreflangs: [], robots: [], openGraph: [], twitter: [],
    jsonLd: [], internalLinks: [], images: [], markdownAlternates: [], mainText: "", mainTextSource: "none", truncated: false,
  };
  if (html.length > MAX_HTML_CHARS) {
    return { ...result, truncated: true, error: "html_limit" };
  }
  const documentUrl = URL.parse(url);
  if (!documentUrl || !["https:", "http:"].includes(documentUrl.protocol)) {
    return { ...result, error: "invalid_url" };
  }
  let root: Root;
  try {
    root = processor.parse(html);
  } catch {
    return { ...result, error: "invalid_html" };
  }
  const budget = { remaining: MAX_FIELDS, truncated: false };
  const text: VisibleText = { main: [], body: [], mainLength: 0, bodyLength: 0, sawMain: false };
  walkHtml({ root, documentUrl, result, budget, text });
  result.mainTextSource = text.sawMain ? "main" : text.bodyLength > 0 ? "body" : "none";
  result.mainText = (text.sawMain ? text.main : text.body).join("").replace(/\s+/gu, " ").trim();
  result.truncated ||= budget.truncated || (text.sawMain ? text.mainLength : text.bodyLength) > MAX_MAIN_CHARS;
  return result;
}

function walkHtml({ root, documentUrl, result, budget, text }: {
  root: Root; documentUrl: URL; result: SeoHtmlResult; budget: FieldBudget; text: VisibleText;
}): void {
  const base = { url: documentUrl, seen: false };
  let visited = 0;
  const links = new Set<string>();
  const stack: HtmlFrame[] = [{ node: root, inHead: false, hidden: false, inMain: false, inBody: false }];
  while (stack.length > 0) {
    const frame = stack.pop()!;
    visited++;
    if (visited > MAX_NODES) {
      result.truncated = true;
      break;
    }
    const node = visitHtmlFrame({ frame, text });
    if (!node) {
      continue;
    }
    const tag = node.type === "element" ? node.tagName : "";
    const childFrame = childContext({ node, frame });
    visitHtmlElement({ node, context: childFrame, text, base, documentUrl, result, budget, links });
    if (BLOCK_TAGS.has(tag)) {
      stack.push({ node, ...childFrame, separator: true });
      appendVisibleText({ value: "\n", frame: childFrame, text });
    }
    for (let index = node.children.length - 1; index >= 0; index--) {
      stack.push({ node: node.children[index], ...childFrame });
    }
  }
  result.internalLinks = [...links];
}

function visitHtmlElement({ node, context, text, base, documentUrl, result, budget, links }: {
  node: Root | Element; context: HtmlContext; text: VisibleText; base: { url: URL; seen: boolean };
  documentUrl: URL; result: SeoHtmlResult; budget: FieldBudget; links: Set<string>;
}): void {
  if (context.inMain) {
    text.sawMain = true;
  }
  if (node.type !== "element") {
    return;
  }
  if (node.tagName === "base" && context.inHead && !base.seen) {
    base.seen = true;
    base.url = URL.parse(attribute({ node, name: "href" }), documentUrl) ?? documentUrl;
  }
  extractElement({ node, inHead: context.inHead, result, budget });
  collectInternalLink({ node, hidden: context.hidden, documentUrl, baseUrl: base.url, links, result });
}

function visitHtmlFrame({ frame, text }: { frame: HtmlFrame; text: VisibleText }): Root | Element | undefined {
  const { node } = frame;
  if (node.type === "text" || frame.separator) {
    const value = frame.separator ? "\n" : node.type === "text" ? node.value : "";
    appendVisibleText({ value, frame, text });
    return undefined;
  }
  if ((node.type === "root" || node.type === "element")
    && !(node.type === "element" && ["svg", "math", "template"].includes(node.tagName))) {
    return node;
  }
  return undefined;
}

function childContext({ node, frame }: { node: Element | Root; frame: HtmlFrame }): HtmlContext {
  const tag = node.type === "element" ? node.tagName : "";
  return {
    inHead: frame.inHead || tag === "head",
    inBody: frame.inBody || tag === "body",
    inMain: frame.inMain || tag === "main" || (node.type === "element" && attribute({ node, name: "role" }) === "main"),
    hidden: frame.hidden || (node.type === "element" && isHidden(node)),
  };
}

function appendVisibleText({ value, frame, text }: { value: string; frame: Pick<HtmlContext, "inBody" | "inMain" | "hidden">; text: VisibleText }): void {
  if (frame.hidden || !frame.inBody) {
    return;
  }
  if (text.bodyLength < MAX_MAIN_CHARS) {
    text.body.push(value.slice(0, MAX_MAIN_CHARS - text.bodyLength));
  }
  text.bodyLength += value.length;
  if (frame.inMain) {
    if (text.mainLength < MAX_MAIN_CHARS) {
      text.main.push(value.slice(0, MAX_MAIN_CHARS - text.mainLength));
    }
    text.mainLength += value.length;
  }
}

function collectInternalLink({ node, hidden, documentUrl, baseUrl, links, result }: { node: Element; hidden: boolean; documentUrl: URL; baseUrl: URL; links: Set<string>; result: SeoHtmlResult }): void {
  if (node.tagName !== "a" || hidden) {
    return;
  }
  const href = attribute({ node, name: "href" });
  const target = href ? URL.parse(href, baseUrl) : null;
  if (target && target.origin === documentUrl.origin && ["http:", "https:"].includes(target.protocol) && !links.has(target.href)) {
    if (links.size < MAX_LINKS && target.href.length <= MAX_FIELD_CHARS) {
      links.add(target.href);
    } else {
      result.truncated = true;
    }
  }
}

function extractElement(context: ElementEvidence): void {
  const { node, inHead, result, budget } = context;
  const tag = node.tagName;
  if (tag === "title") {
    if (takeField(budget)) {
      result.titles.push({ value: textContent({ node, limit: MAX_FIELD_CHARS, budget }), inHead });
    }
  } else if (tag === "meta") {
    extractMetaEvidence(context);
  } else if (tag === "link") {
    extractLinkEvidence(context);
  } else if (tag === "img" && takeField(budget)) {
    result.images.push({ src: bounded({ value: attribute({ node, name: "src" }), budget }), alt: bounded({ value: attribute({ node, name: "alt" }), budget }), inHead });
  } else if (tag === "script" && attribute({ node, name: "type" }).split(";")[0].trim().toLowerCase() === "application/ld+json" && takeField(budget)) {
    const json = textContent({ node, limit: MAX_JSON_CHARS + 1, budget });
    result.jsonLd.push(summarizeJsonLd({ json, inHead, budget }));
  }
}

function extractMetaEvidence({ node, inHead, result, budget }: ElementEvidence): void {
  const name = attribute({ node, name: "name" }).toLowerCase();
  const property = attribute({ node, name: "property" }).toLowerCase();
  const value = bounded({ value: attribute({ node, name: "content" }), budget });
  const field = { name: property || name, value, inHead };
  if (name === "description" && takeField(budget)) {
    result.descriptions.push({ value, inHead });
  } else if ((name === "robots" || /bot|crawler|spider|slurp|ia_archiver/iu.test(name)) && takeField(budget)) {
    result.robots.push({ ...field, name });
  } else if (property.startsWith("og:") && takeField(budget)) {
    result.openGraph.push(field);
  } else if ((name.startsWith("twitter:") || property.startsWith("twitter:")) && takeField(budget)) {
    result.twitter.push(field);
  }
}

function extractLinkEvidence({ node, inHead, result, budget }: ElementEvidence): void {
  const rel = attribute({ node, name: "rel" }).toLowerCase().split(/\s+/u);
  const href = bounded({ value: attribute({ node, name: "href" }), budget });
  if (rel.includes("canonical") && takeField(budget)) {
    result.canonicals.push({ value: href, inHead });
  }
  if (rel.includes("alternate")) {
    const language = attribute({ node, name: "hrefLang" });
    if (Object.hasOwn(node.properties, "hrefLang") && takeField(budget)) {
      result.hreflangs.push({ href, language: bounded({ value: language, budget }), inHead });
    }
    if (attribute({ node, name: "type" }).split(";")[0].trim().toLowerCase() === "text/markdown" && takeField(budget)) {
      result.markdownAlternates.push({ value: href, inHead });
    }
  }
}

function summarizeJsonLd({ json, inHead, budget }: { json: string; inHead: boolean; budget: FieldBudget }): SeoJsonLdSummary {
  const summary: SeoJsonLdSummary = { inHead, valid: false, properties: [], truncated: false };
  if (json.length > MAX_JSON_CHARS) {
    budget.truncated = true;
    return { ...summary, truncated: true, error: "json_ld_limit" };
  }
  let value: unknown;
  try {
    value = JSON.parse(json);
  } catch {
    return { ...summary, error: "invalid_json_ld" };
  }
  summary.valid = true;
  const stack = [{ value, path: "", depth: 0 }];
  let visited = 0;
  while (stack.length > 0) {
    const item = stack.pop()!;
    visited++;
    if (visited > MAX_NODES || item.depth > MAX_JSON_DEPTH || budget.remaining <= 0) {
      summary.truncated = true;
      budget.truncated = true;
      break;
    }
    collectJsonLdValue({ item, stack, summary, budget });
  }
  return summary;
}

function collectJsonLdValue({ item, stack, summary, budget }: {
  item: JsonLdFrame; stack: JsonLdFrame[]; summary: SeoJsonLdSummary; budget: FieldBudget;
}): void {
  if (item.value !== null && typeof item.value === "object") {
    const entries = Object.entries(item.value);
    for (let index = entries.length - 1; index >= 0; index--) {
      const [key, child] = entries[index];
      const segment = key.replace(/~/gu, "~0").replace(/\//gu, "~1");
      stack.push({ value: child, path: `${item.path}/${segment}`, depth: item.depth + 1 });
    }
  } else if (typeof item.value === "string" || typeof item.value === "boolean" || (typeof item.value === "number" && Number.isFinite(item.value)) || item.value === null) {
    takeField(budget);
    summary.properties.push({ path: bounded({ value: item.path, budget }), value: typeof item.value === "string" ? bounded({ value: item.value, budget }) : item.value });
  }
}

function attribute({ node, name }: { node: Element; name: string }): string {
  const value = node.properties[name];
  return Array.isArray(value) ? value.join(" ") : typeof value === "string" || typeof value === "number" ? String(value) : "";
}

function isHidden(node: Element): boolean {
  return NON_VISIBLE_TAGS.has(node.tagName) || node.properties.hidden === true || attribute({ node, name: "ariaHidden" }) === "true" || /(?:^|;)\s*(?:display\s*:\s*none|visibility\s*:\s*hidden|content-visibility\s*:\s*hidden)\s*(?:!important)?\s*(?:;|$)/iu.test(attribute({ node, name: "style" }));
}

function textContent({ node, limit, budget }: { node: Element; limit: number; budget: FieldBudget }): string {
  let value = "";
  let visited = 0;
  const stack: Nodes[] = [...node.children].reverse();
  while (stack.length > 0) {
    const child = stack.pop()!;
    visited++;
    if (visited > MAX_NODES || value.length > limit) {
      budget.truncated = true;
      break;
    }
    if (child.type === "text") {
      value += child.value.slice(0, limit + 1 - value.length);
    } else if (child.type === "element") {
      for (let index = child.children.length - 1; index >= 0; index--) {
        stack.push(child.children[index]);
      }
    }
  }
  if (value.length > limit) {
    budget.truncated = true;
  }
  return value.slice(0, limit);
}

function takeField(budget: FieldBudget): boolean {
  if (budget.remaining <= 0) {
    budget.truncated = true;
    return false;
  }
  budget.remaining--;
  return true;
}

function bounded({ value, budget }: { value: string; budget: FieldBudget }): string {
  if (value.length > MAX_FIELD_CHARS) {
    budget.truncated = true;
  }
  return value.slice(0, MAX_FIELD_CHARS);
}

export interface SeoHtmlResult {
  titles: SeoHtmlValue[];
  descriptions: SeoHtmlValue[];
  canonicals: SeoHtmlValue[];
  hreflangs: { href: string; language: string; inHead: boolean }[];
  robots: SeoHtmlMeta[];
  openGraph: SeoHtmlMeta[];
  twitter: SeoHtmlMeta[];
  jsonLd: SeoJsonLdSummary[];
  internalLinks: string[];
  images: { src: string; alt: string; inHead: boolean }[];
  markdownAlternates: SeoHtmlValue[];
  mainText: string;
  mainTextSource: "main" | "body" | "none";
  truncated: boolean;
  error?: string;
}

interface SeoHtmlValue { value: string; inHead: boolean }
interface SeoHtmlMeta extends SeoHtmlValue { name: string }
interface SeoJsonLdSummary {
  inHead: boolean;
  valid: boolean;
  /** JSON Pointer paths preserve graph identity and references without returning arbitrary nested data. */
  properties: { path: string; value: string | number | boolean | null }[];
  truncated: boolean;
  error?: string;
}

interface FieldBudget { remaining: number; truncated: boolean }
interface JsonLdFrame { value: unknown; path: string; depth: number }
interface ElementEvidence { node: Element; inHead: boolean; result: SeoHtmlResult; budget: FieldBudget }
interface VisibleText {
  main: string[];
  body: string[];
  mainLength: number;
  bodyLength: number;
  sawMain: boolean;
}
interface HtmlContext {
  inHead: boolean;
  inBody: boolean;
  inMain: boolean;
  hidden: boolean;
}
interface HtmlFrame extends HtmlContext { node: Nodes; separator?: boolean }
