/** @aiPurpose Keep media picker searches literal and compatible with D1. */
import "server-only";

import { or, sql } from "drizzle-orm";
import { cmsMediaTable } from "@xsaas/app/db/schema.ts";

/** @aiPurpose Match literal media names and alt text without D1 LIKE pattern limits. @aiUsage Blank queries leave the picker unfiltered. */
export function getCmsMediaSearchCondition({ search }: { search?: string }) {
  const query = search?.trim();
  if (!query) {
    return undefined;
  }
  return or(
    sql`instr(lower(${cmsMediaTable.fileName}), lower(${query})) > 0`,
    sql`instr(lower(${cmsMediaTable.alt}), lower(${query})) > 0`
  );
}
