import { cmsNavigationKeys } from "@xsaas/app/config/cms-collections.ts";
import { CMS_COLOR_MAX_LENGTH, CMS_ICON_KEY_MAX_LENGTH, CMS_ICON_UPLOAD_MAX_LENGTH, CMS_MAX_NAVIGATION_NODES, CMS_NAVIGATION_TITLE_MAX_LENGTH, SLUG_MAX_LENGTH } from "@xsaas/app/config/constants.ts";
import { isAllowedIconPrefix } from "@xsaas/saas-server/modules/cms/policy/cms-icons.ts";
import { DEFAULT_LOCALE, LOCALES } from "@xsaas/app/config/i18n/config.ts";
import { encodeValidationMessage, maxString, requiredString, trimmedString, z, validationKey } from "@xsaas/saas-server/contracts/validation.ts";
import { idField } from "@xsaas/saas-server/contracts/schemas/fields.ts";
import { cmsNavigationNodeTypeTuple } from "@xsaas/saas-server/modules/cms/model/index.ts";

const navigationTitleField = trimmedString({ min: 1, max: CMS_NAVIGATION_TITLE_MAX_LENGTH });

// An Iconify key, `{prefix}:{name}`. The client sends the key and never the SVG body: the server
// is the only writer of `iconBody`, so this pattern is what bounds what a save can ask us to fetch.
// Length before pattern, and `abort: true`,  so the regex never runs on an unbounded string.
// The prefix check pins the licensed catalog here, where the admin reads the message, instead of
// letting `parseIconKey` refuse it a layer down as a bare NOT_FOUND.
const cmsIconKeyField = requiredString().max(CMS_ICON_KEY_MAX_LENGTH, { error: encodeValidationMessage("maxLength", { max: CMS_ICON_KEY_MAX_LENGTH }), abort: true }).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*:[a-z0-9]+(?:-[a-z0-9]+)*$/, { error: validationKey("invalidIconKey"), abort: true }).refine((key) => isAllowedIconPrefix(key.slice(0, key.indexOf(":"))), { error: validationKey("invalidIconKey"), abort: true });

const cmsNavigationFlatNodeSchema = z.object({
  id: idField(),
  parentId: (idField()).nullable(),
  nodeType: z.enum(cmsNavigationNodeTypeTuple),
  title: navigationTitleField,
  // Per-locale title overrides; repository sanitizes/drops default-locale + empties.
  titleTranslations: ((z.partialRecord(z.enum(LOCALES), maxString(CMS_NAVIGATION_TITLE_MAX_LENGTH))).nullable()).optional(),
  icon: ((cmsIconKeyField).nullable()).optional(),
  // The uploaded `<svg>` behind a `custom:` key. The client sends the document, never the parsed
  // body: `saveCmsNavigationTree` re-parses it, so the server stays the only writer of `iconBody`.
  // Sent only for a key the stored tree holds no body for, so an unchanged tree carries none.
  iconSvg: ((maxString(CMS_ICON_UPLOAD_MAX_LENGTH)).nullable()).optional(),
  // A CSS colour token, not free text — the same rule the tag badge colour follows.
  iconColor: ((maxString(CMS_COLOR_MAX_LENGTH)).nullable()).optional(),
  entryId: (idField()).nullable(),
  slugSegment: (maxString(SLUG_MAX_LENGTH)).nullable(),
  sortOrder: z.number().int().min(0),
});

export const saveCmsNavigationTreeSchema = z.object({
  navigationKey: z.enum(cmsNavigationKeys),
  // The whole tree arrives in one payload, so the node count is bounded like every other input.
  items: z.array(cmsNavigationFlatNodeSchema).max(CMS_MAX_NAVIGATION_NODES),
});

export const translateNavTitleSchema = z.object({
  title: trimmedString({
    min: 1,
    max: CMS_NAVIGATION_TITLE_MAX_LENGTH,
    minMessage: validationKey("titleRequired"),
  }),
  sourceLocale: (z.enum(LOCALES)).prefault(DEFAULT_LOCALE),
});
