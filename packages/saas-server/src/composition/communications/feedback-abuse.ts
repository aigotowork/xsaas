/** @aiPurpose Adapt shared KV rate limits and Turnstile checks without weakening feedback failure policy. */
import "server-only";
import { isTurnstileEnabled } from "@xsaas/app/config/flags.ts";
import { checkRateLimit } from "@xsaas/saas-cloudflare/runtime/rate-limit.ts";
import { validateTurnstileToken } from "@xsaas/saas-cloudflare/runtime/validate-captcha.ts";
import { RATE_LIMITS, RateLimitError } from "@xsaas/saas-cloudflare/runtime/with-rate-limit.ts";
import type { FeedbackChallenge, FeedbackRateLimiter } from "@xsaas/saas-server/modules/feedback/index.ts";

const FEEDBACK_LIMITS = {
  "submit-ip": RATE_LIMITS.FEEDBACK_SUBMIT_IP,
  "submit-user": RATE_LIMITS.FEEDBACK_SUBMIT_USER,
  "contact-admin": RATE_LIMITS.FEEDBACK_CONTACT_ADMIN,
};

/** @aiPurpose Supply current configured challenge policy. @aiUsage Disabled/test behavior remains owned by existing flags and captcha validation. */
export function createFeedbackChallenge(): FeedbackChallenge {
  return { isEnabled: isTurnstileEnabled, validate: validateTurnstileToken };
}

/** @aiPurpose Charge feedback's shared buckets and preserve retry metadata. @aiUsage KV failures propagate; the feedback service maps them to unavailable instead of failing open. */
export function createFeedbackRateLimiter({ now }: { now: () => Date }): FeedbackRateLimiter {
  return {
    async charge({ bucket, key }) {
      const config = FEEDBACK_LIMITS[bucket];
      const result = await checkRateLimit({ key, options: config });
      if (!result.success) {
        const resetSeconds = Math.max(1, Math.ceil(result.reset - now().getTime() / 1_000));
        throw new RateLimitError(resetSeconds, {
          limit: result.limit, remaining: result.remaining, resetSeconds, windowInSeconds: config.windowInSeconds,
        });
      }
    },
  };
}
