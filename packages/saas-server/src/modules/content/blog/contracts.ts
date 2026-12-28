import type { Metadata } from "next";
import type { Locale } from "@xsaas/app/config/i18n/config.ts";
import type { ContentRead, ContentSummary } from "../contracts";
import type { BlogAuthor, BlogTag } from "./selectors";

export interface BlogCollection {
  posts: ContentSummary[];
  authors: BlogAuthor[];
  tags: BlogTag[];
}
export interface BlogListingInput { locale: Locale; pathname: string; page?: number }
export interface BlogListing extends BlogCollection {
  author?: BlogAuthor;
  tag?: BlogTag;
  facts: ContentSummary["facts"];
  totalCount: number;
  totalPages: number;
}
export interface BlogReader {
  readCollection(locale: Locale): Promise<BlogCollection>;
  findPost(input: { locale: Locale; slug: string }): Promise<ContentRead | null>;
  readPost(input: { locale: Locale; slug: string }): Promise<ContentRead>;
  readListing(input: BlogListingInput): Promise<BlogListing | null>;
  listingMetadata(input: BlogListingInput): Promise<Metadata>;
}
