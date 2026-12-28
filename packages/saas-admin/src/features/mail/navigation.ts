/** @aiPurpose Constrain mail investigation return links to local mail tasks or the originating feedback detail. */
import { feedbackReturnHref } from "../feedback/navigation";

const MAIL_RETURN_MAX_LENGTH = 8_192;

/** @aiPurpose Restore a mail task or feedback origin with its complete query. @aiUsage Pass the URL returnTo value before rendering a localized link; arbitrary destinations are rejected. */
export function mailReturnHref(value?: string): string {
  return value && value.length <= MAIL_RETURN_MAX_LENGTH && /^\/admin\/mail(?:\/[\w-]+)?(?:\?[^#\\\p{Cc}]*)?$/u.test(value) ? value : feedbackReturnHref(value) ?? "/admin/mail";
}
