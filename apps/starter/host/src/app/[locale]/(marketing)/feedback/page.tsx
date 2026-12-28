import { createApplicationSeoPageService } from "@xsaas/saas-server/composition/seo/index.ts";
import { readCodePageFacts } from "@xsaas/saas-server/modules/content/index.ts";
/** @aiPurpose Render the localized one-time feedback entry with public metadata. */
import type { Locale } from "@xsaas/app/config/i18n/config.ts";
import { buildDeclaredPageMetadata } from "@xsaas/saas-server/modules/seo/output/index.ts";

import { FeedbackForm } from "./feedback-form";

/** @aiPurpose Describe the public feedback entry in its URL locale. @aiUsage Framework metadata entry; no request session is needed. */
export async function generateMetadata({ params }: { params: Promise<{ locale: Locale }> }) {
  const { locale } = await params;
  return buildDeclaredPageMetadata({ seo: createApplicationSeoPageService(), readCodePageFacts, pathname: "/feedback", locale });
}

/** @aiPurpose Render the one-time feedback form. @aiUsage Public localized route; submission derives trusted identity on the server. */
export default function FeedbackPage() {
  return <FeedbackForm />;
}
