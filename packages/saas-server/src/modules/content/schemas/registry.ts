/** @aiPurpose Bound public file authors and tags independently from CMS accounts. */
import { CMS_TITLE_MAX_LENGTH } from "@xsaas/app/config/constants.ts";
import { z } from "../../../contracts/validation.ts";
import { fileContentIdSchema, fileContentSlugSchema } from "./frontmatter.ts";
import { FILE_CONTENT_LIMITS as limits } from "./limits.ts";

const label = z.string().trim().min(1).max(CMS_TITLE_MAX_LENGTH);
const description = (z.string().max(1000)).optional();
const url = (z.string().min(1).max(limits.pathLength)).optional();

export const fileContentAuthorsSchema = z.array(z.strictObject({ id: fileContentIdSchema, name: label, description, avatar: url, url })).max(limits.authors);
export const fileContentTagsSchema = z.array(z.strictObject({ id: fileContentIdSchema, slug: fileContentSlugSchema.refine((value) => !value.includes("/")), label, description })).max(limits.tags);
export type FileContentAuthor = z.output<typeof fileContentAuthorsSchema>[number];
export type FileContentTag = z.output<typeof fileContentTagsSchema>[number];
