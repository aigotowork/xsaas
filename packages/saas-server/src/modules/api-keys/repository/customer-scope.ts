/** @aiPurpose Share the public catalog SQL predicate across customer administration projections. */
import "server-only";
import { sql, type SQL, type AnyColumn } from "drizzle-orm";
import { API_SCOPE_NAMES } from "@xsaas/saas-server/runtime/operation/scopes.ts";
export function customerApiKeyScopes(column: AnyColumn): SQL {
  return sql`not exists (select 1 from json_each(${column}) where value not in (${sql.join(API_SCOPE_NAMES.map((scope) => sql`${scope}`), sql`, `)}))`;
}

