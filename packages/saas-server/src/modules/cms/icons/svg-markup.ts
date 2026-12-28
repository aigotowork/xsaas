/** @aiPurpose Keep SVG safety scanning, whitespace preservation and document ID isolation together. */
import { CMS_ICON_BODY_MAX_LENGTH } from "@xsaas/app/config/constants.ts";
import type { ActionErrorMessageKey, ActionErrorMessageParams } from "@xsaas/saas-server/contracts/action-error.ts";
import { fnv1a } from "@xsaas/saas-server/runtime/utils/hash.ts";
import { ICON_ID_ATTRIBUTE_PATTERN, prefixIconIds, readQuotedGroups, URL_REFERENCE_PATTERN } from "@xsaas/ui/lib/icon-id-namespace.ts";

/**
 * Elements an icon document may contain.
 *
 * Deny by default, because an element is where capability lives: `<script>` runs, `<style>` restyles
 * the page around it, `<image>` and `<feImage>` load somebody else's bytes, `<a>` navigates,
 * `<foreignObject>` opens the door to HTML, and the animation elements can drive attributes after
 * we have stopped looking. Everything else here only draws, so the list is generous on purpose —
 * a real logo uses filters and gradient inheritance, and refusing it teaches the admin nothing.
 *
 * Attributes are not gated this way. See `findAttributeRejection`.
 */
const ALLOWED_ICON_ELEMENTS = new Set([
  "svg",
  "g",
  "defs",
  "symbol",
  "use",
  "title",
  "desc",
  "switch",
  "path",
  "rect",
  "circle",
  "ellipse",
  "line",
  "polyline",
  "polygon",
  "text",
  "tspan",
  "textPath",
  "clipPath",
  "mask",
  "marker",
  "pattern",
  "linearGradient",
  "radialGradient",
  "stop",
  "filter",
  "feBlend",
  "feColorMatrix",
  "feComponentTransfer",
  "feComposite",
  "feConvolveMatrix",
  "feDiffuseLighting",
  "feDisplacementMap",
  "feDistantLight",
  "feDropShadow",
  "feFlood",
  "feFuncA",
  "feFuncB",
  "feFuncG",
  "feFuncR",
  "feGaussianBlur",
  "feMerge",
  "feMergeNode",
  "feMorphology",
  "feOffset",
  "fePointLight",
  "feSpecularLighting",
  "feSpotLight",
  "feTile",
  "feTurbulence",
]);

// Quote-aware, so a `>` inside an attribute value cannot end a tag early and hide markup from the
// coverage check in `findIconMarkupRejection`.
const ICON_TAG_PATTERN =
  /<\s*\/?\s*([a-zA-Z][a-zA-Z0-9.:-]*)((?:\s+[^\s=/>]+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s"'>]+))?)*)\s*\/?\s*>/g;
const ICON_ATTRIBUTE_PATTERN =
  /([^\s=/>]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+)))?/g;
// An entity is how a rejected string smuggles itself past a literal check, and the schemes are how
// a value loads or runs something. `url(...)` is absent on purpose: it is resolved against the
// document's own ids instead, by `findReferenceRejection`.
const FORBIDDEN_ATTRIBUTE_VALUE = /&#|^\s*(?:javascript|data|vbscript)\s*:/i;
// Backslashes in inline `style` allow CSS hex escapes (e.g. `\75 rl(...)`) to smuggle `url(...)`.
const FORBIDDEN_STYLE_VALUE = /\\|@import\b|expression\s*\(|(?:behavior|-moz-binding)\s*:/i;
// Every `url(` that has to resolve. A count that beats the parsed references means one is
// malformed, which is refused rather than ignored.
const URL_OPENING_PATTERN = /url\s*\(/gi;
// The prolog, the doctype, and anything after the document. Trimmed rather than refused: it sits
// outside the `<svg>` element, so removing it changes nothing the element draws.
const SVG_PROLOG_PATTERN = /^[\s\S]*?(?=<svg[\s>])/i;
// Comments inside the element, which Inkscape and a hand-edited file both leave behind. Stripped
// rather than refused: a comment draws nothing, and `findIconMarkupRejection` cannot read past one.
const SVG_COMMENT_PATTERN = /<!--[\s\S]*?-->/g;
/**
 * Elements removed rather than refused, because they draw nothing and hold foreign XML our flat
 * scanner cannot read. An Inkscape save carries both; refusing it over bookkeeping would be the
 * kind of breakage this parser exists to avoid.
 */
const NON_RENDERING_ELEMENT_PATTERN =
  /<metadata\b[\s\S]*?<\/metadata\s*>|<([a-zA-Z][\w.-]*:[\w.-]+)\b[^>]*?(?:\/>|>[\s\S]*?<\/\1\s*>)/gi;
// Match `href` and any namespace-prefixed `*:href` (e.g. `xlink:href`, custom `xmlns:x` aliases).
const SVG_REFERENCE_ATTRIBUTE_PATTERN = /(?:^|:)href$/;

/**
 * Elements whose character data draws. Anywhere else a text node paints nothing, so its whitespace
 * is only formatting; inside these it is content, and collapsing a run moves the glyphs.
 */
const WHITESPACE_SIGNIFICANT_ELEMENTS = new Set(["text", "tspan", "textpath"]);

// A tag split into its quoted values and the gaps between them, so a run inside a value is
// collapsed on its own terms and a `>` inside one is never mistaken for the end of the tag.
const TAG_SEGMENT_PATTERN = /"[^"]*"|'[^']*'|[^"']+/g;
const WHITESPACE_RUN_PATTERN = /\s+/g;
const CLOSING_TAG_PATTERN = /^<\s*\//;
const SELF_CLOSING_TAG_PATTERN = /\/\s*>$/;

/** The names that carry a reference, so their value has to name an id in this same document. */
function isReferenceAttribute(name: string): boolean {
  return SVG_REFERENCE_ATTRIBUTE_PATTERN.test(name);
}

/** Every `id` the document defines — all a reference inside it is allowed to point at. */
function collectIconIds(markup: string): Set<string> {
  const ids = new Set<string>();
  ICON_ID_ATTRIBUTE_PATTERN.lastIndex = 0;

  for (
    let match = ICON_ID_ATTRIBUTE_PATTERN.exec(markup);
    match;
    match = ICON_ID_ATTRIBUTE_PATTERN.exec(markup)
  ) {
    ids.add(readQuotedGroups(match[1], match[2], match[3]));
  }

  return ids;
}

/**
 * Why a reference cannot be inlined, or null when it points inside this document.
 *
 * A reference is only safe once it provably resolves within its own icon. An id is scoped to the
 * whole page, not to the `<svg>` that declares it, and a navigation draws many icons at once — so a
 * reference we cannot resolve here is one that would resolve against somebody else's markup at
 * render time, or fetch. `namespaceIconIds` is what makes "inside its own icon" true to begin with.
 */
function findReferenceRejection({
  value,
  ids,
}: {
  value: string;
  ids: Set<string>;
}): IconMarkupRejection | null {
  return value.startsWith("#") && ids.has(value.slice(1))
    ? null
    : {
      key: "Client.Admin.IconErrors.referenceNotDefined",
      params: { reference: value },
      diagnostic: `references "${value}", which is not defined inside the icon`,
    };
}

function findUrlReferenceRejection({
  value,
  ids,
}: {
  value: string;
  ids: Set<string>;
}): IconMarkupRejection | null {
  const openings = value.match(URL_OPENING_PATTERN)?.length ?? 0;

  if (openings === 0) {
    return null;
  }

  const references = Array.from(value.matchAll(URL_REFERENCE_PATTERN));

  if (references.length !== openings) {
    return {
      key: "Client.Admin.IconErrors.unreadableReference",
      diagnostic: "carries a reference we could not read",
    };
  }

  for (const reference of references) {
    const rejection = findReferenceRejection({
      value: readQuotedGroups(reference[1], reference[2], reference[3]),
      ids,
    });

    if (rejection) {
      return rejection;
    }
  }

  return null;
}

/**
 * Why one attribute cannot reach the DOM, or null when it may.
 *
 * Allow by default, unlike the element rule. The long tail of SVG presentation attributes is what
 * makes a real file render — `preserveAspectRatio`, `vector-effect`, `paint-order`,
 * `color-interpolation-filters`, every `fe*` primitive's own inputs — and a name allowlist refuses
 * whichever of them nobody thought to list. What actually carries risk is narrow: a handler, a
 * value that loads or runs something, and a reference that points outside the icon.
 */
function findAttributeRejection({
  name,
  value,
  ids,
}: {
  name: string;
  value: string;
  ids: Set<string>;
}): IconMarkupRejection | null {
  if (name.startsWith("on")) {
    return {
      key: "Client.Admin.IconErrors.eventHandler",
      diagnostic: "is an event handler",
    };
  }

  if (FORBIDDEN_ATTRIBUTE_VALUE.test(value) || (name === "style" && FORBIDDEN_STYLE_VALUE.test(value))) {
    return {
      key: "Client.Admin.IconErrors.unsafeAttributeValue",
      diagnostic: "carries a value we do not inline",
    };
  }

  if (isReferenceAttribute(name)) {
    return findReferenceRejection({ value, ids });
  }

  return findUrlReferenceRejection({ value, ids });
}

/**
 * The one rule that decides whether an SVG document may reach `dangerouslySetInnerHTML`. Pure and
 * total: it names the reason a document is refused, or returns null when it is safe to inline.
 */
/** @aiPurpose Select the existing refusal reason for unsafe or unreadable SVG markup. @aiUsage Called by CMS icon read/write admission; preserve its keyed diagnostic. */
export function findIconMarkupRejection(markup: string): IconMarkupRejection | null {
  if (markup.length > CMS_ICON_BODY_MAX_LENGTH) {
    return {
      key: "Client.Admin.IconErrors.markupTooLong",
      params: { max: CMS_ICON_BODY_MAX_LENGTH },
      diagnostic: `longer than ${CMS_ICON_BODY_MAX_LENGTH} characters`,
    };
  }

  return findSvgMarkupRejection(markup);
}

/** @aiPurpose Reject unsafe or unreadable SVG markup without the navigation-icon length cap. @aiUsage Shared by CMS icon and media SVG admission. */
export function findSvgMarkupRejection(markup: string): IconMarkupRejection | null {
  if (markup.includes("<!") || markup.includes("<?")) {
    return {
      key: "Client.Admin.IconErrors.unsupportedContent",
      diagnostic: "contains a comment, a processing instruction, or CDATA",
    };
  }

  const ids = collectIconIds(markup);
  let cursor = 0;
  ICON_TAG_PATTERN.lastIndex = 0;

  for (let tag = ICON_TAG_PATTERN.exec(markup); tag; tag = ICON_TAG_PATTERN.exec(markup)) {
    if (markup.slice(cursor, tag.index).includes("<")) {
      return {
        key: "Client.Admin.IconErrors.unreadableMarkup",
        diagnostic: "contains markup this parser could not read",
      };
    }
    cursor = tag.index + tag[0].length;

    const [, elementName, rawAttributes] = tag;
    if (!ALLOWED_ICON_ELEMENTS.has(elementName)) {
      return {
        key: "Client.Admin.IconErrors.elementNotAllowed",
        params: { element: elementName },
        diagnostic: `<${elementName}> is not an allowed element`,
      };
    }

    const rejection = findTagAttributeRejection({ rawAttributes, ids });
    if (rejection) {
      return rejection;
    }
  }

  if (markup.slice(cursor).includes("<")) {
    return {
      key: "Client.Admin.IconErrors.unreadableMarkup",
      diagnostic: "contains markup this parser could not read",
    };
  }

  return null;
}

function findTagAttributeRejection({ rawAttributes, ids }: {
  rawAttributes: string | undefined;
  ids: Set<string>;
}): IconMarkupRejection | null {
  ICON_ATTRIBUTE_PATTERN.lastIndex = 0;
  for (
    let attribute = ICON_ATTRIBUTE_PATTERN.exec(rawAttributes ?? "");
    attribute;
    attribute = ICON_ATTRIBUTE_PATTERN.exec(rawAttributes ?? "")
  ) {
    const rejection = findAttributeRejection({
      name: attribute[1].toLowerCase(),
      value: attribute[2] ?? attribute[3] ?? attribute[4] ?? "",
      ids,
    });
    if (rejection) {
      return {
        ...rejection,
        params: { ...rejection.params, attribute: attribute[1] },
        diagnostic: `"${attribute[1]}" ${rejection.diagnostic}`,
      };
    }
  }
  return null;
}

/** One tag with its formatting gone: the runs between attributes, and the runs inside each value. */
function minifyIconTag(tag: string): string {
  return tag
    .replace(TAG_SEGMENT_PATTERN, (segment) =>
      segment.startsWith('"') || segment.startsWith("'")
        ? `${segment[0]}${segment.slice(1, -1).replace(WHITESPACE_RUN_PATTERN, " ").trim()}${segment[0]}`
        : segment.replace(WHITESPACE_RUN_PATTERN, " "))
    .replace(/^< *\/ */, "</")
    .replace(/^< +/, "<")
    .replace(/ *(\/?)>$/, "$1>");
}

/** One text node: kept as written inside a text element, otherwise collapsed and dropped if empty. */
function minifyTextNode({ text, preserve }: { text: string; preserve: boolean }): string {
  if (preserve) {
    return text;
  }

  return text.trim() === "" ? "" : text.replace(WHITESPACE_RUN_PATTERN, " ");
}

/**
 * The indentation and the line breaks an exported file carries, removed before we measure the
 * document against `CMS_ICON_BODY_MAX_LENGTH` and store it. Whitespace is a separator everywhere in
 * SVG except the character data of a text element, which this walk hands through untouched.
 */
/** @aiPurpose Remove formatting whitespace without changing SVG text-node content. @aiUsage Call before stable keying or storage of parsed icon documents. */
export function minifyIconMarkup(markup: string): string {
  let minified = "";
  let cursor = 0;
  let textDepth = 0;
  ICON_TAG_PATTERN.lastIndex = 0;

  for (let tag = ICON_TAG_PATTERN.exec(markup); tag; tag = ICON_TAG_PATTERN.exec(markup)) {
    minified += minifyTextNode({
      text: markup.slice(cursor, tag.index),
      preserve: textDepth > 0,
    });
    cursor = tag.index + tag[0].length;
    minified += minifyIconTag(tag[0]);

    if (
      WHITESPACE_SIGNIFICANT_ELEMENTS.has(tag[1].toLowerCase())
      && !SELF_CLOSING_TAG_PATTERN.test(tag[0])
    ) {
      textDepth = CLOSING_TAG_PATTERN.test(tag[0]) ? Math.max(textDepth - 1, 0) : textDepth + 1;
    }
  }

  return minified + minifyTextNode({ text: markup.slice(cursor), preserve: textDepth > 0 });
}

/**
 * Rewrites every id in a document, and every reference to one, behind a fingerprint of that
 * document. That and `minifyIconMarkup` are the only edits we make to an uploaded file.
 *
 * Two icons on one page routinely define the same id — `id="a"` is ordinary in exported logos — and
 * the browser resolves `url(#a)` against the whole page, so the second icon would silently paint
 * with the first one's gradient. Deriving the prefix from the markup keeps it stable across renders.
 * Two copies of the same icon still share it, so `CmsIcon` adds a prefix per rendered copy.
 */
/** @aiPurpose Isolate document-local SVG IDs and references with a stable content fingerprint. @aiUsage Call before an icon document is stored or rendered. */
export function namespaceIconIds(markup: string): string {
  return prefixIconIds({ markup, namespace: `ci${fnv1a(markup)}` });
}

/** Trim non-rendering SVG wrappers before minification, preserving the upload parser's edit order. */
/** @aiPurpose Trim non-rendering upload content and minify the remaining SVG document. @aiUsage Call after validating the upload boundary and closing SVG tag. */
export function prepareUploadedSvgMarkup({ svg, closingIndex }: { svg: string; closingIndex: number }): string {
  return minifyIconMarkup(
    svg
      .slice(0, svg.indexOf(">", closingIndex) + 1)
      .replace(SVG_PROLOG_PATTERN, "")
      .replace(SVG_COMMENT_PATTERN, "")
      .replace(NON_RENDERING_ELEMENT_PATTERN, ""),
  );
}

interface IconMarkupRejection {
  key: ActionErrorMessageKey;
  params?: ActionErrorMessageParams;
  diagnostic: string;
}
