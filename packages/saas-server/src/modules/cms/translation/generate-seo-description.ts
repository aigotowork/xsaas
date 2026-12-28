import "server-only";

import type { CollectionsUnion } from "@xsaas/app/config/cms-collections.ts";
import { SITE_NAME, SITE_URL, CMS_SEO_DESCRIPTION_MAX_LENGTH } from "@xsaas/app/config/constants.ts";
import { DEFAULT_LOCALE, LOCALE_LABELS, type Locale } from "@xsaas/app/config/i18n/config.ts";
import { loadCatalog } from "@xsaas/i18n/message-catalogs.ts";
import type { JSONContent } from "@tiptap/core";
import { extractTextFromContent } from "@xsaas/saas-server/modules/cms/rendering/extract-text-from-content.ts";
import type { CmsAiText, CmsTranslationService } from "../contracts";
import { truncateSeoDescription } from "@xsaas/saas-server/modules/cms/translation/seo-description.ts";

type GenerateSeoDescriptionParams = {
  title: string;
  content: JSONContent;
  collectionSlug: CollectionsUnion;
  locale?: Locale;
};

export function createCmsSeoGenerator({ ai }: { ai(): Promise<CmsAiText | null> }): Pick<CmsTranslationService, "generateSeoDescription"> {
  async function generateSeoDescription({
    title,
    content,
    collectionSlug,
    locale = DEFAULT_LOCALE,
  }: GenerateSeoDescriptionParams): Promise<string | null> {
    try {
      const AI = await ai();

      if (!AI) {
        return null;
      }

      // Extract plain text from TipTap JSON content
      const plainText = extractTextFromContent(content);

      // Extract first 1000 characters for context
      // This gives the AI enough context while staying within token limits
      const contentPreview = plainText.slice(0, 1000).trim();

      const languageName = LOCALE_LABELS[locale];
      // Default-locale catalog, not the request locale: AI prompt context should be deterministic.
      const siteSeoDescription = (await loadCatalog(DEFAULT_LOCALE)).Landing.meta.description;

      const prompt = `Generate a concise SEO meta description (maximum ${CMS_SEO_DESCRIPTION_MAX_LENGTH} characters) for a ${collectionSlug} entry with the following title and content preview:

  Title: "${title}"
  Website Name: "${SITE_NAME}"
  Website URL: "${SITE_URL}"
  Website SEO Description: "${siteSeoDescription}"

  Content Preview:
  \`\`\`markdown
  ${contentPreview}
  \`\`\`

  The description should be:
  - Written in ${languageName} (locale "${locale}"), matching the language of the content
  - Compelling and informative
  - Include relevant keywords naturally
  - Exactly ${CMS_SEO_DESCRIPTION_MAX_LENGTH} characters or less
  - Written in a way that encourages clicks
  - Appropriate for a ${collectionSlug} entry

  Return only the description text, no quotes or additional text.`;

      const response = await AI.generate({ prompt, maxTokens: 100 });

      if (!response) {
        return null;
      }

      // Clean up the response and ensure it's max ${CMS_SEO_DESCRIPTION_MAX_LENGTH} characters
      let description = response.trim();

      // Remove quotes if present
      description = description.replace(/^["']|["']$/g, "");

      return truncateSeoDescription(description) || null;
    } catch (error) {
      console.error("Error generating SEO description:", error);
      return null;
    }
  }

  return { generateSeoDescription };
}
