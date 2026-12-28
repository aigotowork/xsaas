/** @aiPurpose Capture pre-registration share attribution and continue in the URL locale. */
import { runWithFrameworkRequest } from "@xsaas/saas-vinext/utils/request-transport.ts";
import { notFound } from "next/navigation";
import { isEnabledLocale } from "@xsaas/app/config/i18n/config.ts";
import { redirect } from "@xsaas/saas-vinext/i18n/navigation.ts";
import { createApplicationReferralCandidates } from "@xsaas/saas-server/composition/promotion/accounts.ts";
import { withRateLimit, RATE_LIMITS } from "@xsaas/saas-cloudflare/runtime/with-rate-limit.ts";

/** @aiPurpose Resolve a referral share link. @aiUsage GET /r/[code]; redirects to signup after bounded, expiring candidate capture. */
export async function GET(_request: Request, { params }: { params: Promise<{ locale: string; code: string }> }) {
  return runWithFrameworkRequest({ method: "GET", run: () => withRateLimit(async () => {
    const { code, locale } = await params;
    if (!isEnabledLocale(locale)) {
      notFound();
    }
    await createApplicationReferralCandidates().capture({ code });
    return redirect({ href: "/sign-up", locale });
  }, RATE_LIMITS.SIGN_UP) });
}
