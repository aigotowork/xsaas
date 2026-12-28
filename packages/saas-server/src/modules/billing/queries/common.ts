/** @aiPurpose Validate staff pagination and build scope-bound, stable stored-fact queries. */
import "server-only";
import { canonical } from "../ledger/values";
import { z } from "@xsaas/saas-server/contracts/validation.ts";
import { billingQueryEntries, billingQueryTimeSchema } from "@xsaas/saas-server/modules/billing/schemas/console/common.ts";
import { BILLING_QUERY_CURSOR_MAX_LENGTH, BILLING_QUERY_DEFAULT_DAYS, BILLING_QUERY_DEFAULT_LIMIT, type BillingQueryInput, type BillingQueryPage, type BillingQueryPosition, type BillingQueryTime } from "./contracts";

const DAY_MS = 86_400_000;
const commonSchema = z.object(billingQueryEntries);

/** @aiPurpose Validate the common bounded query shape and select the root page limit. @aiUsage Use before issuing a staff root query. */
export function queryLimit(input: BillingQueryInput): number {
  commonSchema.parse(input);
  return input.page?.limit ?? BILLING_QUERY_DEFAULT_LIMIT;
}

/** @aiPurpose Keep the default observation window stable across cursor pages. @aiUsage Apply this UTC millisecond window to broad stored-fact collections. */
export function queryWindow({ input, now = Date.now() }: { input: BillingQueryInput; now?: number }): BillingQueryTime {
  queryLimit(input);
  const cursor = readCursor(input);
  return input.time ?? cursor?.window ?? { from: Math.max(0, now - BILLING_QUERY_DEFAULT_DAYS * DAY_MS), until: now + 1 };
}

/** @aiPurpose Validate continuation identity before a stored-fact query. */
export function queryContinuation({ input, collection }: { input: BillingQueryInput; collection: string }): BillingQueryPosition | null {
  const cursor = readCursor(input);
  if (cursor && cursor.binding !== queryBinding({ input, collection })) { throw new Error("invalid_billing_cursor"); }
  return cursor?.position ?? null;
}

/** @aiPurpose Project one bounded page with stable continuation and truthful stored-fact coverage. @aiUsage Supply limit plus one root rows and their native cursor position. */
export function queryPage<T>({ rows, input, collection, position, now = Date.now(), limitations = [] }: {
  rows: T[];
  input: BillingQueryInput;
  collection: string;
  position: (row: T) => BillingQueryPosition;
  now?: number;
  limitations?: string[];
}): BillingQueryPage<T> {
  const limit = queryLimit(input);
  const cursor = readCursor(input);
  if (cursor && cursor.binding !== queryBinding({ input, collection })) {
    throw new Error("invalid_billing_cursor");
  }
  const items = rows.slice(0, limit);
  const last = items.at(-1);
  const nextCursor = rows.length > limit && last ? canonical({ version: 1, binding: queryBinding({ input, collection }),
    window: queryWindow({ input, now }), position: position(last) }) : null;
  if (nextCursor && nextCursor.length > BILLING_QUERY_CURSOR_MAX_LENGTH) {
    throw new Error("billing_cursor_too_large");
  }
  return { items, nextCursor, evaluatedAt: now, scope: input.scope,
    coverage: { basis: "stored_facts", complete: limitations.length === 0, limitations } };
}

function queryBinding({ input, collection }: { input: BillingQueryInput; collection: string }): string {
  const { page: __page, ...filters } = input;
  return canonical({ collection, filters });
}

function readCursor(input: BillingQueryInput): QueryCursor | null {
  if (!input.page?.cursor) {
    return null;
  }
  const parsed: unknown = JSON.parse(input.page.cursor);
  const result = cursorSchema.safeParse(parsed);
  if (!result.success) {
    throw new Error("invalid_billing_cursor");
  }
  return result.data;
}

const cursorSchema = z.strictObject({
  version: z.literal(1),
  binding: z.string().max(BILLING_QUERY_CURSOR_MAX_LENGTH),
  window: billingQueryTimeSchema,
  position: z.strictObject({ time: z.number().int().min(0), id: z.string().min(1).max(4096) }),
});
interface QueryCursor {
  version: 1;
  binding: string;
  window: BillingQueryTime;
  position: BillingQueryPosition;
}
