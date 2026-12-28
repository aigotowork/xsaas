/** @aiPurpose Preserve the server feedback collection scope through details and contact pagination. */
import type { ListFeedbackInput } from "@xsaas/saas-server/modules/feedback/index.ts";

const FEEDBACK_RETURN_MAX_LENGTH = 8_192;

/** @aiPurpose Serialize the validated collection scope once for all feedback navigation. @aiUsage Supply the parsed server query; contactPage belongs to the detail view. */
export function feedbackCollectionQuery(query: ListFeedbackInput): URLSearchParams {
  return new URLSearchParams({ page: String(query.page), pageSize: String(query.pageSize), ...(query.state ? { state: query.state } : {}), ...(query.source ? { source: query.source } : {}) });
}

/** @aiPurpose Validate the originating feedback detail used by channel record return links. @aiUsage Mail and notification pages may return to a feedback detail, never an arbitrary URL. */
export function feedbackReturnHref(value?: string): string | null {
  return value && value.length <= FEEDBACK_RETURN_MAX_LENGTH && /^\/admin\/feedback\/[\w-]+(?:\?[^#\\\p{Cc}]*)?$/u.test(value) ? value : null;
}
