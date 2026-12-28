
import { landingFaqMessages } from "@xsaas/app/generated/i18n/messages.ts";
import "server-only";

import { FAQ_ENTRIES, FAQ_QUESTION_KEY } from "@xsaas/app/config/constants/public-site/faq.ts";
import type { Locale } from "@xsaas/app/config/i18n/config.ts";
import { getMessages } from "@xsaas/i18n/translator.ts";
import type { JsonLdNode } from "./json-ld";

// An answer in structured data is plain text, so every rich tag the spec knows resolves to its own
// inner text and the markup is dropped.
const MARKUP_HANDLERS = { code: (chunks: string) => chunks, link: (chunks: string) => chunks };

/**
 * Google retired FAQ rich results in 2023; kept because answer engines read `FAQPage` for an answer.
 */
export async function buildFaqQuestions(locale: Locale): Promise<JsonLdNode[]> {
  const t = await getMessages({ locale, module: landingFaqMessages });

  return FAQ_ENTRIES.map((entry) => ({
    "@type": "Question",
    name: t.format(`${entry.key}.${FAQ_QUESTION_KEY}`),
    acceptedAnswer: {
      "@type": "Answer",
      // Newline-joined, not space-joined: the answers are intro-plus-bullets, and running them
      // into one paragraph is exactly what makes an extracted answer unreadable.
      text: entry.answer.map((part) => t.format.markup(part.key, MARKUP_HANDLERS)).join("\n"),
    },
  }));
}
