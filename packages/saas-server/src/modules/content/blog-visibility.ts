import "server-only";
import { DEFAULT_LOCALE } from "@xsaas/app/config/i18n/config.ts";
import type { ContentService } from "@xsaas/saas-server/modules/content/contracts.ts";

/** Read a fresh content capability after commit; a failed source cannot become an empty blog. */
export async function getFreshPublishedBlogPostCount({ content }: { content: Pick<ContentService, "listCollection"> }): Promise<number> {
  const result = await content.listCollection({ collection: "blog", locale: DEFAULT_LOCALE });
  if (result.kind === "failure") {
    throw new Error("Blog visibility source unavailable");
  }
  return result.kind === "disabled" ? 0 : result.items.length;
}
