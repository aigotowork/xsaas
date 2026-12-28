import "server-only";

import type { ContentCollection, ContentRead, ContentSummary } from "../contracts";
import type { ContentFiles } from "../ports";

export async function readFileContent({ summary, collection, files }: { summary: ContentSummary; collection: ContentCollection; files: ContentFiles }): Promise<ContentRead | null> {
  const { candidate } = summary.facts;
  const entry = files.manifest.entries.find((item) => item.sourceId === candidate.source.sourceId && item.id === candidate.source.recordId && item.locale === candidate.contentLocale && item.collection === collection);
  if (!entry || entry.frontmatter.status !== "published") {
    return null;
  }
  const text = summary.discovery.markdown === "complete" ? await files.readText({ token: entry.bodyToken, locale: entry.locale }) : null;
  return { ...summary, group: [], body: { format: "mdx", token: entry.bodyToken }, headings: entry.headings, markdown: text?.markdown ?? undefined };
}
