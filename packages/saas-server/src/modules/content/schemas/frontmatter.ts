/** @aiPurpose Validate trusted repository frontmatter before it becomes public content. */
import { CMS_MAX_TAGS_PER_ENTRY, CMS_SEO_DESCRIPTION_MAX_LENGTH, CMS_TITLE_MAX_LENGTH, SLUG_MAX_LENGTH } from "@xsaas/app/config/constants.ts";
import { timestampString, z } from "../../../contracts/validation.ts";
import { FILE_CONTENT_LIMITS as limits } from "./limits.ts";

export const fileContentIdSchema = z.string().min(1).max(limits.idLength).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
export const fileContentSlugSchema = z.string().min(1).max(limits.pathLength).refine(isFileContentSlug);
const title = z.string().trim().min(1).max(CMS_TITLE_MAX_LENGTH);
const description = z.string().trim().min(1).max(CMS_SEO_DESCRIPTION_MAX_LENGTH);
const url = z.string().min(1).max(limits.pathLength);
const timestamp = z.string().max(40).check(timestampString()).refine((value) => {
  const calendarDate = new Date(`${value.slice(0, 10)}T00:00:00Z`);
  return Number.isFinite(Date.parse(value)) && Number.isFinite(calendarDate.getTime()) && calendarDate.toISOString().slice(0, 10) === value.slice(0, 10);
}).transform((value) => new Date(value).toISOString());
const dimension = z.number().int().min(1).max(limits.imageDimension);
const fileContentImageSchema = z.strictObject({ url, alt: title, width: dimension.optional(), height: dimension.optional() });
const seo = z.strictObject({
  title: title.optional(), description: description.optional(), socialImage: fileContentImageSchema.optional(),
  indexing: z.enum(["inherit", "allow", "deny"]).optional(), sitemap: z.enum(["inherit", "include", "exclude"]).optional(),
  canonical: (z.strictObject({ url, reason: z.string().trim().min(1).max(500) })).optional(),
});
const discovery = z.strictObject({
  markdown: z.enum(["complete", "unsupported", "disabled"]).prefault("complete"),
  search: z.enum(["body", "summary", "disabled"]).prefault("body"),
  llms: z.enum(["include", "exclude"]).prefault("include"),
});

export const fileContentFrontmatterSchema = z.strictObject({
  id: fileContentIdSchema, title, description, slug: fileContentSlugSchema.optional(),
  status: z.enum(["draft", "published", "archived"]),
  publishedAt: timestamp.optional(), modifiedAt: timestamp.optional(),
  authors: (z.array(fileContentIdSchema).max(limits.authorsPerEntry)).prefault([]),
  tags: (z.array(fileContentIdSchema).max(CMS_MAX_TAGS_PER_ENTRY)).prefault([]),
  cover: fileContentImageSchema.optional(), seo: seo.prefault({}),
  discovery: discovery.prefault({ markdown: "complete", search: "body", llms: "include" }),
  aliases: (z.array(z.strictObject({ id: fileContentIdSchema, slug: fileContentSlugSchema })).max(limits.aliases)).prefault([]),
});

export type FileContentFrontmatter = z.output<typeof fileContentFrontmatterSchema>;

/** @aiPurpose Reject ambiguous route spellings. @aiUsage Used by schemas and build path checks. */
function isFileContentSlug(value: string): boolean {
  const segments = value.split("/");
  return segments.length <= limits.pathSegments && segments.every((segment) =>
    segment.length > 0 && segment.length <= SLUG_MAX_LENGTH && segment !== "." && segment !== ".." &&
    !/[\\%?#:\s\p{Cc}]/u.test(segment)
  );
}
