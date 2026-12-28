import "server-only";

import type { ContentCmsGateway } from "../ports";
import { SEO_SOURCE_PAGE_SIZE } from "@xsaas/app/config/constants/seo.ts";
import { retainContentData, type ContentBudget } from "./budget";

export async function readCmsTagLabels({ budget, gateway }: { budget: ContentBudget; gateway: ContentCmsGateway }) {
  const labels = new Map<string, { name: string; description: string | null }>();
  let cursor: string | undefined;
  while (budget.now() < budget.deadlineAt && !budget.diagnostic) {
    const rows = await gateway.listTagLabels({ afterId: cursor, limit: SEO_SOURCE_PAGE_SIZE });
    if (!retainContentData({ budget, value: rows })) {
      break;
    }
    for (const row of rows) {
      const key = JSON.stringify([row.locale, row.slug]);
      if (retainContentData({ budget, value: { key, name: row.name, description: row.description } })) {
        labels.set(key, { name: row.name, description: row.description });
      }
    }
    if (rows.length < SEO_SOURCE_PAGE_SIZE) {
      break;
    }
    cursor = rows.at(-1)?.id;
  }
  return labels;
}
