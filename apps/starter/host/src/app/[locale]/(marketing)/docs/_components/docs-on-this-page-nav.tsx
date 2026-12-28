
import { clientDocsPageMessages } from "@xsaas/app/generated/i18n/messages.ts";
import { getMessages } from "@xsaas/i18n/translator.ts";

import type { Locale } from "@xsaas/app/config/i18n/config.ts";

import { ContentTableOfContentsNav } from "@xsaas/app/host/src/app/[locale]/(marketing)/_components/content/content-table-of-contents-nav.tsx";
import type { TableOfContentsNode } from "@xsaas/saas-server/modules/cms/rendering/index.ts";

interface DocsOnThisPageNavProps {
  nodes: TableOfContentsNode[];
  locale: Locale;
}

export async function DocsOnThisPageNav({ nodes, locale }: DocsOnThisPageNavProps) {
  const t = await getMessages({ locale, module: clientDocsPageMessages });

  return (
    <ContentTableOfContentsNav nodes={nodes} ariaLabel={t.onThisPage()} scrollArea />
  );
}
