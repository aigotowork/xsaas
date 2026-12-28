/** @aiPurpose Bounded keyset paging for Promotion records. */
import type { PromotionPageInput } from "../contracts";

const DEFAULT_PAGE_SIZE = 20;
export const PROMOTION_PAGE_MAX_SIZE = 100;
export const PROMOTION_CURSOR_MAX_LENGTH = 1024;

/** @aiPurpose Normalize a safe stable page. @aiUsage SQL compares createdAt and identity together in descending order. */
export function promotionPage(input: PromotionPageInput = {}): { limit: number; before: { createdAt: number; id: string } | null } {
  const limit = input.limit ?? DEFAULT_PAGE_SIZE;
  if (!Number.isInteger(limit) || limit < 1 || limit > PROMOTION_PAGE_MAX_SIZE) {
    throw new Error("promotion_invalid_page");
  }
  if (!input.cursor) {
    return { limit, before: null };
  }
  if (input.cursor.length > PROMOTION_CURSOR_MAX_LENGTH) {
    throw new Error("promotion_invalid_cursor");
  }
  let value: unknown;
  try {
    value = JSON.parse(decodeURIComponent(atob(input.cursor)));
  } catch {
    throw new Error("promotion_invalid_cursor");
  }
  if (!Array.isArray(value) || value.length !== 2 || !Number.isSafeInteger(value[0]) || typeof value[1] !== "string" || !value[1] || value[1].length > PROMOTION_CURSOR_MAX_LENGTH) {
    throw new Error("promotion_invalid_cursor");
  }
  return { limit, before: { createdAt: value[0], id: value[1] } };
}

/** @aiPurpose Continue after a returned row without offset drift. @aiUsage Use only the last included row when more records exist. */
export function promotionCursor(input: { createdAt: number; id: string }): string {
  return btoa(encodeURIComponent(JSON.stringify([input.createdAt, input.id])));
}
