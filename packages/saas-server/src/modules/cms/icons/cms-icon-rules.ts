/** @aiPurpose Compose SVG upload admission, Iconify resolution and navigation icon source rules. */
import { CMS_CUSTOM_ICON_SLUG_MAX_LENGTH, CMS_ICON_SEARCH_RESULTS_PER_SET, CMS_ICON_UPLOAD_MAX_LENGTH } from "@xsaas/app/config/constants.ts";
import {
  CMS_CUSTOM_ICON_PREFIX,
  isAllowedIconPrefix,
  isIconifySetPrefix,
  type CmsIconPrefix,
  type CmsIconSetPrefix,
} from "@xsaas/saas-server/modules/cms/policy/cms-icons.ts";
import { ActionError, type ActionErrorMessageKey, type ActionErrorMessageParams } from "@xsaas/saas-server/contracts/action-error.ts";
import type { CmsIconBody } from "@xsaas/saas-server/modules/cms/model/index.ts";
import { fnv1a } from "@xsaas/saas-server/runtime/utils/hash.ts";
import { generateSlug } from "@xsaas/saas-server/runtime/utils/slugify.ts";
import { findIconMarkupRejection, minifyIconMarkup, namespaceIconIds, prepareUploadedSvgMarkup } from "./svg-markup";

// Iconify's own fallback when a set declares no dimensions.
const ICONIFY_DEFAULT_ICON_SIZE = 16;
// An alias chain is one or two links in practice; the cap only stops a malformed document looping.
const ICON_ALIAS_MAX_DEPTH = 4;

/** Every set a stored icon key may name: the licensed Iconify sets, plus our own uploads. */

/** One icon set's share of a search result. Empty sets are dropped before this reaches the picker. */
export interface CmsIconSearchGroup {
  prefix: CmsIconSetPrefix;
  icons: Array<CmsIconBody & { key: string }>;
}

interface IconifyIconEntry {
  body?: string;
  width?: number;
  height?: number;
}

interface IconifyAliasEntry {
  parent?: string;
  width?: number;
  height?: number;
}

export interface IconifySetResponse {
  icons?: Record<string, IconifyIconEntry>;
  aliases?: Record<string, IconifyAliasEntry>;
  not_found?: string[];
  width?: number;
  height?: number;
}

/** The write-path gate: returns the document unchanged, or throws with the reason it was refused. */
export function sanitizeIconMarkup(markup: string): string {
  const rejection = findIconMarkupRejection(markup);

  if (rejection) {
    throw createCmsIconError({
      code: "UNPROCESSABLE_ENTITY",
      key: rejection.key,
      params: rejection.params,
      diagnostic: `Icon markup rejected: ${rejection.diagnostic}`,
    });
  }

  return markup;
}

/**
 * The read-path gate, same rule as `sanitizeIconMarkup`. A row written before the rule tightened is
 * dropped on the way out instead of failing the page it appears on.
 */
export function isSafeIconMarkup(markup: string): boolean {
  return findIconMarkupRejection(markup) === null;
}

/**
 * One uploaded file turned into the document we store: the `<svg>` element and everything inside it,
 * minified, with its ids namespaced. Those two edits are the only ones we make.
 *
 * Pure and total: it returns the icon or throws with the reason the file was refused. Nothing is
 * rebuilt, repainted, or resized — a document that renders wrong here renders wrong in a browser
 * too, which is the only way an admin can reason about what they uploaded.
 */
export function parseUploadedSvgIcon(svg: string): CmsIconBody {
  if (svg.length > CMS_ICON_UPLOAD_MAX_LENGTH) {
    throw createCmsIconError({
      code: "UNPROCESSABLE_ENTITY",
      key: "Client.Admin.IconErrors.uploadTooLarge",
      params: { max: CMS_ICON_UPLOAD_MAX_LENGTH },
      diagnostic: `That SVG is larger than ${CMS_ICON_UPLOAD_MAX_LENGTH} characters.`,
    });
  }

  const closingIndex = svg.toLowerCase().lastIndexOf("</svg");

  if (!/<svg[\s>]/i.test(svg) || closingIndex < 0) {
    throw createCmsIconError({
      code: "UNPROCESSABLE_ENTITY",
      key: "Client.Admin.IconErrors.notSvgDocument",
      diagnostic: "That file is not an SVG document.",
    });
  }

  const document = prepareUploadedSvgMarkup({ svg, closingIndex });

  return { markup: sanitizeIconMarkup(namespaceIconIds(document)) };
}

/**
 * Splits `lucide:house` or `custom:my-logo`, refusing a prefix outside the licensed catalog and
 * our own uploads, so a hand-edited save cannot pull an icon from a set the picker never offers.
 * The prefix is also the routing decision: `custom` resolves against D1, everything else against
 * the icon service.
 */
export function parseIconKey(key: string): { prefix: CmsIconPrefix; name: string } {
  const separatorIndex = key.indexOf(":");
  const prefix = key.slice(0, separatorIndex);
  const name = key.slice(separatorIndex + 1);

  if (separatorIndex < 0 || !name || !isAllowedIconPrefix(prefix)) {
    throw createCmsIconError({
      code: "NOT_FOUND",
      key: "Client.Admin.IconErrors.invalidIconKey",
      params: { key },
      diagnostic: `"${key}" is not an icon we can use.`,
    });
  }

  return { prefix, name };
}

/**
 * The key an uploaded icon is stored under: a readable half taken from the file name, and a
 * fingerprint of the markup. The fingerprint is what makes the key stable — re-uploading the same
 * file lands on the same key, so the picker's "used in this navigation" row dedupes it and a save
 * that does not change the icon sends no SVG at all. Two files that happen to share a name get
 * different keys, which a bare `custom:logo` could not do.
 *
 * Not integrity: `fnv1a` has no collision resistance, and it does not need any. The gate on what
 * may be inlined is `sanitizeIconMarkup`, which runs on every document whatever its key says.
 */
export function buildCustomIconKey({ label, markup }: { label: string; markup: string }): string {
  const slug = generateSlug(label).slice(0, CMS_CUSTOM_ICON_SLUG_MAX_LENGTH).replace(/-+$/, "");

  return `${CMS_CUSTOM_ICON_PREFIX}:${slug || "icon"}-${fnv1a(markup)}`;
}

function isCustomIconKey(key: string): boolean {
  return key.startsWith(`${CMS_CUSTOM_ICON_PREFIX}:`);
}

/**
 * Resolves one requested name inside a set document, or null when the set does not hold it or the
 * markup is something we refuse to inline. An alias holds only a `parent`, so follow the chain to
 * the real entry; alias-level transforms (rotate, flip) are not applied, which keeps the picker
 * preview and the public render identical.
 *
 * Iconify serves inner markup and the dimensions separately, so the `<svg>` element is built here.
 * That is the one place a document is constructed rather than kept: the shape comes from a
 * documented API, not from a file somebody exported, and it leaves one stored shape for the
 * renderer — an uploaded document and a catalog icon are indistinguishable downstream.
 */
export function resolveSetIcon({
  document,
  name,
}: {
  document: IconifySetResponse;
  name: string;
}): CmsIconBody | null {
  let currentName = name;
  let width: number | undefined;
  let height: number | undefined;

  for (let depth = 0; depth < ICON_ALIAS_MAX_DEPTH; depth += 1) {
    const icon = document.icons?.[currentName];

    if (icon?.body) {
      const viewBoxWidth = width ?? icon.width ?? document.width ?? ICONIFY_DEFAULT_ICON_SIZE;
      const viewBoxHeight = height ?? icon.height ?? document.height ?? ICONIFY_DEFAULT_ICON_SIZE;
      // Namespaced here rather than at the call site: this is the only place a set document turns
      // into markup we store, and a catalog icon carries ids as readily as an uploaded one.
      const markup = namespaceIconIds(
        minifyIconMarkup(
          `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${viewBoxWidth} ${viewBoxHeight}">`
          + `${icon.body}</svg>`,
        ),
      );

      return isSafeIconMarkup(markup) ? { markup } : null;
    }

    const alias = document.aliases?.[currentName];
    if (!alias?.parent) {
      return null;
    }

    width = width ?? alias.width;
    height = height ?? alias.height;
    currentName = alias.parent;
  }

  return null;
}

/**
 * Splits one search response into a bounded slice per set. Trimming here rather than after the
 * body fetch is the point: a wide search returns hundreds of keys, and every one we keep costs a
 * name in a document request and ~400 bytes in the response.
 */
export function groupIconKeysBySet(keys: string[]): Map<CmsIconSetPrefix, string[]> {
  const keysByPrefix = new Map<CmsIconSetPrefix, string[]>();

  for (const key of keys) {
    const prefix = key.slice(0, key.indexOf(":"));

    if (!isIconifySetPrefix(prefix)) {
      continue;
    }

    const kept = keysByPrefix.get(prefix) ?? [];
    if (kept.length < CMS_ICON_SEARCH_RESULTS_PER_SET) {
      kept.push(key);
      keysByPrefix.set(prefix, kept);
    }
  }

  return keysByPrefix;
}

interface NavigationIconNode {
  id: string;
  icon?: string | null;
  /** The uploaded document behind a `custom:` key, sent only when the stored tree has no body. */
  iconSvg?: string | null;
}

interface StoredNavigationIcon {
  id: string;
  icon: string | null;
  iconBody: CmsIconBody | null;
}

interface NavigationIconResolution {
  /** Iconify keys with no body already pinned in the stored tree — the only ones a save fetches. */
  fetchKeys: string[];
  /** Uploaded documents to parse, keyed by icon key. Parsing happens here, never on the client. */
  uploadedSvgByKey: Map<string, string>;
  /** Bodies the stored tree already holds, keyed by icon key, so an unchanged icon costs nothing. */
  existingBodyByKey: Map<string, CmsIconBody>;
}

/**
 * Decides where every icon on a save gets its markup from. Pure: the repository calls it, makes one
 * `requireIconBodies` call for `fetchKeys`, parses `uploadedSvgByKey`, and reads
 * `existingBodyByKey` for everything else. Between them the three cover every key on the tree.
 *
 * A key the stored tree already holds a body for wins over a document submitted with it, so a
 * client cannot replace the markup behind a key another node is already drawing.
 */
export function resolveNavigationIconBodies({
  items,
  existingItems,
}: {
  items: NavigationIconNode[];
  existingItems: StoredNavigationIcon[];
}): NavigationIconResolution {
  const existingBodyByKey = collectStoredNavigationIconBodies(existingItems);

  // Collected before anything is checked, because a document attached to one row covers every row
  // that names the same key — the editor cannot promise which of them the client sends it on.
  const uploadedSvgByKey = new Map<string, string>();
  for (const item of items) {
    if (item.icon && item.iconSvg && !existingBodyByKey.has(item.icon)) {
      uploadedSvgByKey.set(item.icon, item.iconSvg);
    }
  }

  const fetchKeys = new Set<string>();
  for (const item of items) {
    if (!item.icon || existingBodyByKey.has(item.icon)) {
      continue;
    }

    if (!isCustomIconKey(item.icon)) {
      fetchKeys.add(item.icon);
      continue;
    }

    if (!uploadedSvgByKey.has(item.icon)) {
      // The upload is the only source for this key: nothing to look it up in, and pinning the key
      // without markup would leave the row drawing the type fallback with no way back.
      throw createCmsIconError({
        code: "UNPROCESSABLE_ENTITY",
        key: "Client.Admin.IconErrors.uploadDetached",
        params: { key: item.icon },
        diagnostic: `The uploaded icon "${item.icon}" is no longer attached. Upload it again on that row.`,
      });
    }
  }

  return {
    fetchKeys: Array.from(fetchKeys),
    uploadedSvgByKey,
    existingBodyByKey,
  };
}

function collectStoredNavigationIconBodies(existingItems: StoredNavigationIcon[]): Map<string, CmsIconBody> {
  const existingBodyByKey = new Map<string, CmsIconBody>();
  for (const stored of existingItems) {
    // Same guard as `collectIconBodies`: a row written under an older shape carries no document,
    // and reusing it would pin `undefined` onto every node that names its key.
    if (stored.icon && typeof stored.iconBody?.markup === "string" && !existingBodyByKey.has(stored.icon)) {
      existingBodyByKey.set(stored.icon, stored.iconBody);
    }
  }
  return existingBodyByKey;
}

/** Keep server diagnostics intact while safe-action translates the keyed refusal for the admin. */
export function createCmsIconError({
  code,
  key,
  params,
  diagnostic,
}: {
  code: string;
  key: ActionErrorMessageKey;
  params?: ActionErrorMessageParams;
  diagnostic: string;
}): ActionError {
  const error = new ActionError<string>(code, { key, params });
  error.message = diagnostic;
  return error;
}
