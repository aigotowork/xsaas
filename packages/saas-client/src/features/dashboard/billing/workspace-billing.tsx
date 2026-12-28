"use client";

import { clientBillingPlatformMessages, clientDashboardBillingMessages, clientDashboardWorkspaceMessages } from "@xsaas/app/generated/i18n/messages.ts";





import { PageHeader } from "@xsaas/saas-client/features/dashboard/components/page-header.tsx";
import { Alert, AlertDescription, AlertTitle } from "@xsaas/ui/components/feedback/alert.tsx";

import type { getWorkspaceBillingViewAction } from "@xsaas/app/generated/browser/workspaces.ts";
import { getWorkspaceKind } from "@xsaas/saas-server/modules/workspaces/policy/index.ts";

import { useMessages } from "@xsaas/i18n/client.ts";
import { Link } from "@xsaas/saas-client/runtime/navigation.tsx";
import { PlanCards } from "@xsaas/saas-client/features/dashboard/teams/[teamSlug]/billing/_components/plan-cards.tsx";
import { AddonCards } from "@xsaas/saas-client/features/dashboard/teams/[teamSlug]/billing/_components/addon-cards.tsx";
import { CustomerPortalButton } from "@xsaas/saas-client/features/dashboard/teams/[teamSlug]/billing/_components/customer-portal-button.tsx";

type WorkspaceBillingProps = NonNullable<NonNullable<Awaited<ReturnType<typeof getWorkspaceBillingViewAction>>>["data"]>;

/**
 * @aiPurpose Render one authorized tenant's billing with personal or shared navigation.
 * @aiUsage Supply the authorized native HTTP snapshot; this presenter owns no subscription reads.
 */
export function WorkspaceBilling({ team, canManage, subscription, trialEligible, billingEnabled }: WorkspaceBillingProps) {
  const t = useMessages(clientDashboardBillingMessages);
  const tWorkspace = useMessages(clientDashboardWorkspaceMessages);
  const tPlatform = useMessages(clientBillingPlatformMessages);
  const kind = getWorkspaceKind(team);
  const isPersonal = kind === "personal";

  const header = (
    <PageHeader
      items={[
        { href: "/dashboard", label: t.breadcrumbDashboard() },
        { href: isPersonal ? "/dashboard" : `/dashboard/teams/${team.slug}`, label: isPersonal ? tWorkspace.personalName() : team.name },
        { href: isPersonal ? "/dashboard/billing" : `/dashboard/teams/${team.slug}/billing`, label: t.breadcrumbBilling() },
      ]}
    />
  );

  return (
    <>
      {header}
      <div className="container mx-auto flex flex-col gap-8 px-5 py-8">
        {!billingEnabled && <Alert>
          <AlertTitle>{t.title()}</AlertTitle>
          <AlertDescription>{t.billingDisabledNotice()}</AlertDescription>
        </Alert>}
        <div>
          <h1 className="text-3xl font-bold">{t.title()}</h1>
          <p className="mt-2 text-muted-foreground">{isPersonal ? tWorkspace.billingDescription() : t.subtitle()}</p>
          {canManage && <Link className="mt-3 inline-block underline underline-offset-4" href={`/dashboard/billing/history?workspaceId=${encodeURIComponent(team.id)}`}>{tPlatform.openHistory()}</Link>}
        </div>

        {!canManage && (
          <Alert>
            <AlertDescription>{t.readOnlyNotice()}</AlertDescription>
          </Alert>
        )}

        {/* PlanCards reads the query Stripe appends when a payment method redirects back here. */}
        {billingEnabled && subscription && <>
          <PlanCards
            teamId={team.id}
            workspaceKind={kind}
            currentPlanId={subscription.planId}
            currentInterval={subscription.interval}
            status={subscription.status}
            planExpiresAt={subscription.planExpiresAt}
            cancelAtPeriodEnd={subscription.cancelAtPeriodEnd}
            needsPaymentAction={subscription.needsPaymentAction}
            canManage={canManage}
            isTrialEligible={trialEligible}
          />
        </>}

        {billingEnabled && subscription && <AddonCards
          teamId={team.id}
          workspaceKind={kind}
          addons={subscription.addons}
          currentInterval={subscription.interval}
          status={subscription.status}
          cancelAtPeriodEnd={subscription.cancelAtPeriodEnd}
          canManage={canManage}
        />}

        {billingEnabled && canManage && team.stripeCustomerId && (
          <div className="flex flex-col items-start gap-3 rounded-lg border p-4 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-sm text-muted-foreground">{t.manageBillingDescription()}</p>
            <CustomerPortalButton teamId={team.id} />
          </div>
        )}
      </div>
    </>
  );
}
