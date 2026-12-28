import { createRandomId } from "@xsaas/saas-server/runtime/utils/random-token.ts";
import { browserActionClient } from "@xsaas/app/generated/browser/client.ts";
import type { AdminScreenInput } from "@xsaas/saas-admin/composition/contracts.ts";
const { readAdminBillingReviewObject } = browserActionClient;

/** @aiPurpose Connect an exception's original record, supported actions and persistent staff decisions. */

import { clientAdminBillingWorkbenchConsoleMessages } from "@xsaas/app/generated/i18n/messages.ts";
import { notFound, rethrowAdminAdmission } from "@xsaas/saas-admin/runtime/errors.ts";
import { getMessages } from "@xsaas/i18n/translator.ts";
import { Link } from "@xsaas/saas-client/runtime/navigation.tsx";

import type { BillingReviewSubject } from "@xsaas/saas-server/modules/billing/queries/reviews/contracts.ts";

import { commerceReturnTo } from "@xsaas/saas-server/modules/administration/billing/console/commerce-presentation.ts";
import { parseWorkbenchReviewQuery, workbenchHref, type WorkbenchSearchParams } from "@xsaas/saas-server/modules/administration/billing/console/workbench-query.ts";
import { billingReviewSubjectSchema } from "@xsaas/saas-server/modules/billing/schemas/console/workbench.ts";
import { AdminPage } from "@xsaas/saas-admin/features/_layouts/admin-page.layout.tsx";
import { BillingResourceShortcuts } from "../../../_components/billing-resource-shortcuts";
import { ReviewObjectPanel, ReviewTable, WorkbenchReadError } from "../../../_workbench/tables";
import { BillingReviewForm } from "../../../_workbench/review-form";
import { WorkbenchPaging, workbenchWindowSearch } from "../../../_workbench/page-tools";

/** @aiPurpose Record review findings while retaining immutable facts and the queue return path. @aiUsage Deep link from workbench or either audit. */
export async function loadScreen({ params, searchParams, locale: contextLocale, signal }: AdminScreenInput) {

  const identity = params;
  const raw = searchParams;
  const t = await getMessages({ locale: contextLocale, module: clientAdminBillingWorkbenchConsoleMessages });
  const parsed = billingReviewSubjectSchema.safeParse({
    kind: identity.kind,
    id: identity.id,
  });
  if (!parsed.success) {
    notFound();
  }
  const subject = parsed.data;
  const path = `/admin/billing/reviews/${encodeURIComponent(subject.kind)}/${encodeURIComponent(subject.id)}`;
  const returnTo =
    commerceReturnTo(
      typeof raw.returnTo === "string" ? raw.returnTo : undefined,
    ) ?? "/admin/billing";
  const state = await readReviewState({ raw, subject, returnTo, signal });
  const originalHref = reviewOriginalHref({ state, subject, path, returnTo });
  return (
    <AdminPage variant="detail"
      title={t.reviewTitle()}
      breadcrumbs={[{ title: t.title(), href: "/admin/billing" }, { title: t.reviewTitle() }]}
      description={<span className="break-all">{t.format(subject.kind)}: {subject.id}</span>}
      extra={
        <nav className="flex flex-wrap gap-4">
          <Link href={returnTo}>{t.back()}</Link>
          {originalHref && <Link href={originalHref}>{t.original()}</Link>}
          <Link href="/admin/billing/audit/reviews">{t.reviews()}</Link>
        </nav>
      }
    >
      <div className="flex min-w-0 flex-col gap-6">
        <BillingResourceShortcuts />
        {state ? (
          <>
            <ReviewObjectPanel object={state.data.object} />
            <section className="flex flex-col gap-4">
              <h2 className="text-lg font-semibold">{t.recordReview()}</h2>
              <BillingReviewForm
                subject={subject}
                initialRequestKey={createRandomId()}
              />
            </section>
            <section className="flex flex-col gap-4">
              <h2 className="text-lg font-semibold">{t.reviewHistory()}</h2>
              <p>{t.windowHelp()}</p>
              <Link
                href={workbenchHref({
                  path: "/admin/billing/audit/reviews",
                  query: { subjectKind: subject.kind, subjectId: subject.id },
                })}
              >
                {t.reviews()}
              </Link>
              <ReviewTable items={state.data.reviews.items} returnTo={returnTo} />
              <WorkbenchPaging
                path={path}
                query={state.query}
                nextCursor={state.data.reviews.nextCursor}
              />
            </section>
          </>
        ) : (
          <WorkbenchReadError />
        )}
      </div>
    </AdminPage>
  );
}

async function readReviewState({ raw, subject, returnTo, signal }: { raw: WorkbenchSearchParams; subject: BillingReviewSubject; returnTo: string; signal: AbortSignal }) {
  try {
    const input = parseWorkbenchReviewQuery({ query: raw });
    const data = await readAdminBillingReviewObject({
      subject,
      reviews: input,
    }, { signal });
    if (!data) {
      notFound();
    }
    return {
      data,
      query: { ...workbenchWindowSearch({ query: raw, input }), returnTo },
    };
  } catch (error) {
    rethrowAdminAdmission(error);
    rethrowAdminAdmission(error);
  }
  return undefined;
}

function reviewOriginalHref({ state, subject, path, returnTo }: {
  state: Awaited<ReturnType<typeof readReviewState>>; subject: BillingReviewSubject; path: string; returnTo: string;
}) {
  const detailsQuery = new URLSearchParams({
    returnTo: workbenchHref({ path, query: state?.query ?? { returnTo } }),
    ...(state?.data.object.target.resource
      ? {
          resourceKind: state.data.object.target.resource.kind,
          resourceId: state.data.object.target.resource.id,
        }
      : {}),
  });
  return state
    ? state.data.object.subject.kind === "payment"
      ? `/admin/billing/purchases/${encodeURIComponent(state.data.object.sourceId ?? "")}?${detailsQuery}`
      : `/admin/billing/${subject.kind === "operation" ? "operations" : "fulfillments"}/${encodeURIComponent(subject.id)}?${detailsQuery}`
    : undefined;
}
