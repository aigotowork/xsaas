"use client";

import { type ClientPromotionCustomerMessages, clientPromotionCustomerMessages } from "@xsaas/app/generated/i18n/messages.ts";
/** @aiPurpose Present real personal promotions with masked referrals and original reward delivery evidence. */


import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@xsaas/ui/components/data-display/card.tsx";
import { Badge } from "@xsaas/ui/components/data-display/badge.tsx";
import { Input } from "@xsaas/ui/components/forms/input.tsx";
import { Label } from "@xsaas/ui/components/forms/label.tsx";
import { buttonVariants } from "@xsaas/ui/components/actions/button.tsx";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@xsaas/ui/components/data-display/table.tsx";
import { SITE_URL } from "@xsaas/app/config/constants.ts";
import { DEFAULT_TIME_ZONE, type Locale } from "@xsaas/app/config/i18n/config.ts";
import { useMessages } from "@xsaas/i18n/client.ts";
import { getPathname, Link } from "@xsaas/saas-client/runtime/navigation.tsx";
import type { browserActionClient } from "@xsaas/app/generated/browser/client.ts";
type CustomerPromotionOverview = Awaited<ReturnType<typeof browserActionClient.getMyPromotionOverview>>;
import type { PromotionCustomerOverviewInput } from "@xsaas/saas-server/modules/promotion/schemas/promotion-customer.ts";
import { PromotionLayout } from "@xsaas/saas-client/features/dashboard/promotions/layouts/promotion-layout.tsx";
import { PromotionCheckInButton, PromotionRedemptionForm, PromotionShareButton } from "@xsaas/saas-client/features/dashboard/promotions/promotion-controls.tsx";

/** @aiPurpose Assemble invitation, gift, participation and history regions. @aiUsage All visible state comes from the authenticated native facade; client islands receive translated labels. */
export function PromotionScreen({ data, page, locale }: {
  data: CustomerPromotionOverview;
  page: PromotionCustomerOverviewInput;
  locale: Locale;
}) {
  const t = useMessages(clientPromotionCustomerMessages);
  const labels = { accepted: t.accepted(), failed: t.failed(), failures: {
    disabled: t.failures.disabled(), unverified: t.failures.unverified(), suspended: t.failures.suspended(),
    target_mismatch: t.failures.target_mismatch(), not_found: t.failures.not_found(), not_active: t.failures.not_active(),
    not_started: t.failures.not_started(), ended: t.failures.ended(), not_eligible: t.failures.not_eligible(),
    already_claimed: t.failures.already_claimed(), request_conflict: t.failures.request_conflict(), limit_reached: t.failures.limit_reached(),
    budget_exhausted: t.failures.budget_exhausted(), not_ready: t.failures.not_ready(), invalid_input: t.failures.invalid_input(),
    revision_conflict: t.failures.revision_conflict(),
  } };
  const failureMessages = new Map(Object.entries(labels.failures));
  function formatFailure(code: string) {
    return failureMessages.get(code) ?? labels.failed;
  }
  const formatDate = new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short", timeZone: DEFAULT_TIME_ZONE });
  const context = { data, page, t: t.format, formatDate, formatFailure };
  return (
    <PromotionLayout
      header={<header className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex flex-col gap-1"><h1 className="text-2xl font-semibold">{t.title()}</h1><p className="text-sm text-muted-foreground">{t.description()} {t.personalOnly()}</p></div>
        <Link href="/dashboard/billing/history" className={buttonVariants({ variant: "outline", size: "sm" })}>{t.viewCreditsAndBenefits()}</Link>
      </header>}
      referrals={<ReferralBlock {...context} locale={locale} />}
      onboarding={<OnboardingBlock {...context} />}
      participation={<>
        <CheckInBlock {...context} labels={labels} />
        <Card>
          <CardHeader><CardTitle><h2>{t.redeemTitle()}</h2></CardTitle><CardDescription>{t.redeemDescription()}</CardDescription></CardHeader>
          <CardContent><PromotionRedemptionForm labels={{ ...labels, submit: t.redeem(), code: t.redemptionCode() }} /></CardContent>
        </Card>
      </>}
    >
      <RewardHistoryBlock {...context} />
    </PromotionLayout>
  );
}

function ReferralBlock({ data, page, t, formatDate, formatFailure, locale }: PromotionBlockProps & { locale: Locale }) {
  const referral = data.referral;
  const shareUrl = referral.ok && referral.value.codeActive
    ? new URL(getPathname({ href: `/r/${encodeURIComponent(referral.value.code)}`, locale }), SITE_URL).href
    : null;
  return (
    <Card className="min-w-0">
      <CardHeader><CardTitle><h2>{t("referralsTitle")}</h2></CardTitle><CardDescription>{t("referralsDescription")}</CardDescription></CardHeader>
      <CardContent className="flex flex-col gap-4">
        {referral.ok ? <>
          <dl className="grid grid-cols-2 gap-3">
            <div><dt className="text-sm text-muted-foreground">{t("registered")}</dt><dd className="text-2xl font-semibold">{referral.value.registered}</dd></div>
            <div><dt className="text-sm text-muted-foreground">{t("verified")}</dt><dd className="text-2xl font-semibold">{referral.value.verified}</dd></div>
          </dl>
          {shareUrl ? <>
          <div className="flex flex-col gap-2"><Label htmlFor="promotion-invitation-code">{t("codeLabel")}</Label><Input id="promotion-invitation-code" value={referral.value.code} readOnly /></div>
          <div className="flex flex-col gap-2"><Label htmlFor="promotion-invitation-link">{t("shareLabel")}</Label><Input id="promotion-invitation-link" value={shareUrl} readOnly /></div>
          <PromotionShareButton url={shareUrl} label={t("copy")} copied={t("copied")} failed={t("failed")} />
          </> : <p className="text-sm text-muted-foreground">{t("failures.not_active")}</p>}
        </> : <p className="text-sm text-muted-foreground">{formatFailure(referral.error.code)}</p>}
        <details>
          <summary className="cursor-pointer text-sm font-medium">{t("referralsDescription")}</summary>
          <ul className="mt-3 flex flex-col gap-3">
            {data.referrals.items.map((referral, index) => <li key={`${referral.registeredAt}:${index}`} className="flex flex-wrap items-center justify-between gap-2 text-sm">
              <span>{referral.displayName}</span>
              <span className="text-muted-foreground">{formatDate.format(new Date(referral.registeredAt))}</span>
              <Badge variant="outline">{referral.verifiedAt === null ? t("registered") : t("verified")}</Badge>
            </li>)}
          </ul>
          {data.referrals.items.length === 0 && <p className="mt-3 text-sm text-muted-foreground">{t("referralEmpty")}</p>}
          <PromotionPager page={page} field="referralCursor" next={data.referrals.nextCursor} t={t} />
        </details>
      </CardContent>
    </Card>
  );
}

function OnboardingBlock({ data, t, formatDate, formatFailure }: PromotionBlockProps) {
  return (
    <Card className="min-w-0">
      <CardHeader><CardTitle><h2>{t("onboardingTitle")}</h2></CardTitle><CardDescription>{t("onboardingDescription")}</CardDescription></CardHeader>
      <CardContent className="flex flex-col gap-4">
        {data.onboarding.length === 0 && <p className="text-sm text-muted-foreground">{t("noGift")}</p>}
        {data.onboarding.map((gift) => <section key={`${gift.campaignId}:${gift.campaignRevision}:${gift.ruleKey}`} className="flex flex-col gap-2">
          <Badge variant="secondary">{gift.admission === "accepted" ? t("admissionAccepted") : gift.admission === "rejected" ? t("admissionRejected") : t("admissionPending")}</Badge>
          {gift.admission === "rejected" && gift.rejectionCode && <p className="text-sm text-muted-foreground">{formatFailure(gift.rejectionCode)}</p>}
          <p className="text-sm font-medium">{t("progress", { succeeded: gift.succeeded, planned: gift.planned })}</p>
          {gift.planned > 0 && <progress className="h-2 w-full accent-primary" value={gift.succeeded} max={gift.planned} aria-label={t("progress", { succeeded: gift.succeeded, planned: gift.planned })} />}
          <p className="text-sm text-muted-foreground">{t("pendingCount", { count: gift.pending })}</p>
          {gift.blocked > 0 && <p className="text-sm">{t("blockedCount", { count: gift.blocked })}</p>}
          {gift.canceled > 0 && <p className="text-sm">{t("canceledCount", { count: gift.canceled })}</p>}
          <dl className="flex flex-col gap-1 text-sm">
            <div><dt className="text-muted-foreground">{t("startsAt")}</dt><dd>{formatDate.format(new Date(gift.startsAt))}</dd></div>
            {gift.nextStartsAt !== null && <div><dt className="text-muted-foreground">{t("nextDelivery")}</dt><dd>{formatDate.format(new Date(gift.nextStartsAt))}</dd></div>}
            {gift.endsAt !== null && <div><dt className="text-muted-foreground">{t("endsAt")}</dt><dd>{formatDate.format(new Date(gift.endsAt))}</dd></div>}
          </dl>
        </section>)}
      </CardContent>
    </Card>
  );
}

function CheckInBlock({ data, page, t, formatDate, formatFailure, labels }: PromotionBlockProps & { labels: { accepted: string; failed: string; failures: Record<string, string> } }) {
  return (
    <Card>
      <CardHeader><CardTitle><h2>{t("checkInsTitle")}</h2></CardTitle></CardHeader>
      <CardContent className="flex flex-col gap-4">
        {data.checkIns.items.length === 0 && <p className="text-sm text-muted-foreground">{t("noCheckIns")}</p>}
        {data.checkIns.items.map((offer) => {
          const status = offer.status.ok ? offer.status.value : null;
          const failure = offer.status.ok ? status?.failure : offer.status.error;
          return <section key={`${offer.campaignId}:${offer.ruleKey}`} className="flex flex-col gap-2">
            <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="text-sm font-medium">{offer.name}</h3><PromotionCheckInButton campaignId={offer.campaignId} ruleKey={offer.ruleKey} disabled={!status?.eligible} labels={{ ...labels, submit: t("claim") }} /></div>
            <p className="text-sm text-muted-foreground">{failure ? formatFailure(failure.code) : status?.eligible ? t("ready") : t("unavailable")}</p>
            {status?.lastClaimAt !== null && status?.lastClaimAt !== undefined && <p className="text-sm">{t("lastClaim")}: {formatDate.format(new Date(status.lastClaimAt))}</p>}
            {status?.nextEligibleAt !== null && status?.nextEligibleAt !== undefined && <p className="text-sm">{t("nextClaim")}: {formatDate.format(new Date(status.nextEligibleAt))}</p>}
          </section>;
        })}
      </CardContent>
      <CardFooter><PromotionPager page={page} field="checkInCursor" next={data.checkIns.nextCursor} t={t} /></CardFooter>
    </Card>
  );
}

function RewardHistoryBlock({ data, page, t, formatDate }: PromotionBlockProps) {
  return (
    <Card className="min-w-0">
      <CardHeader><CardTitle><h2>{t("rewardsTitle")}</h2></CardTitle><CardDescription>{t("rewardsDescription")}</CardDescription></CardHeader>
      <CardContent>
        {data.rewards.items.length === 0 ? <p className="text-sm text-muted-foreground">{t("noRewards")}</p> : <Table>
          <TableHeader><TableRow><TableHead>{t("package")}</TableHead><TableHead>{t("quantity")}</TableHead><TableHead>{t("state")}</TableHead><TableHead>{t("window")}</TableHead></TableRow></TableHeader>
          <TableBody>{data.rewards.items.map((reward) => <TableRow key={reward.rewardId}>
            <TableCell><span className="break-all">{reward.packageRef.id}@{reward.packageRef.revision}</span>
              {reward.fulfillmentIds.length > 0 && <details className="mt-2"><summary className="cursor-pointer text-xs text-muted-foreground">{t("fulfillments")}</summary><ul>{reward.fulfillmentIds.map((id) => <li key={id} className="break-all text-xs">{id}</li>)}</ul></details>}
            </TableCell>
            <TableCell>{reward.quantity}</TableCell>
            <TableCell><Badge variant={reward.displayState === "credited" ? "default" : "outline"}>{t(`states.${reward.displayState}`)}</Badge></TableCell>
            <TableCell><dl className="flex flex-col gap-1 text-xs">
              <div><dt className="text-muted-foreground">{t("startsAt")}</dt><dd>{formatDate.format(new Date(reward.startsAt))}</dd></div>
              {reward.assetExpiresAt !== null && <div><dt className="text-muted-foreground">{t("assetExpiry")}</dt><dd>{formatDate.format(new Date(reward.assetExpiresAt))}</dd></div>}
              {reward.expiresAt !== null && <div><dt className="text-muted-foreground">{t("rewardExpiry")}</dt><dd>{formatDate.format(new Date(reward.expiresAt))}</dd></div>}
              {reward.expiresAt === null && reward.assetExpiresAt === null && <div>{t("noExpiry")}</div>}
            </dl></TableCell>
          </TableRow>)}</TableBody>
        </Table>}
      </CardContent>
      <CardFooter><PromotionPager page={page} field="rewardCursor" next={data.rewards.nextCursor} t={t} /></CardFooter>
    </Card>
  );
}

function PromotionPager({ page, field, next, t }: { page: PromotionCustomerOverviewInput; field: keyof PromotionCustomerOverviewInput; next: string | null; t: CustomerTranslator }) {
  function href(cursor?: string) {
    const values = { ...page, [field]: cursor };
    const search = new URLSearchParams(Object.entries(values).flatMap(([key, value]) => value ? [[key, value]] : []));
    return `/dashboard/promotions${search.size > 0 ? `?${search}` : ""}`;
  }
  return <nav className="mt-3 flex flex-wrap gap-2" aria-label={field === "rewardCursor" ? t("rewardsTitle") : field === "referralCursor" ? t("referralsTitle") : t("checkInsTitle")}>
    {page[field] && <Link href={href()} className={buttonVariants({ variant: "outline", size: "sm" })}>{t("first")}</Link>}
    {next && <Link href={href(next)} className={buttonVariants({ variant: "outline", size: "sm" })}>{t("more")}</Link>}
  </nav>;
}

type CustomerTranslator = ClientPromotionCustomerMessages["format"];
interface PromotionBlockProps {
  data: CustomerPromotionOverview;
  page: PromotionCustomerOverviewInput;
  t: CustomerTranslator;
  formatDate: Intl.DateTimeFormat;
  formatFailure(code: string): string;
}
