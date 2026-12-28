"use client";
/** @aiPurpose Render safe billing facts with independent usage, timeline, purchase and grant cursors. */
import { Link } from "@xsaas/saas-client/runtime/navigation.tsx";
import { useMessages } from "@xsaas/i18n/client.ts";
import { clientBillingPlatformMessages, clientPromotionCustomerMessages } from "@xsaas/app/generated/i18n/messages.ts";
import { Badge } from "@xsaas/ui/components/data-display/badge.tsx";
import { Button } from "@xsaas/ui/components/actions/button.tsx";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@xsaas/ui/components/data-display/card.tsx";
import { Input } from "@xsaas/ui/components/forms/input.tsx";
import { Label } from "@xsaas/ui/components/forms/label.tsx";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@xsaas/ui/components/data-display/table.tsx";
import type { ProductDefinition } from "@xsaas/saas-server/modules/billing/catalog/contracts.ts";
import type { BillingTarget } from "@xsaas/saas-server/modules/billing/catalog/index.ts";
import type { ProductReadiness } from "@xsaas/saas-server/modules/billing/commerce/index.ts";
import type { browserActionClient } from "@xsaas/app/generated/browser/client.ts";
type BillingWorkspaceSummary = Awaited<ReturnType<typeof browserActionClient.getBillingEntitlements>>;
type BillingUsagePage = Awaited<ReturnType<typeof browserActionClient.listBillingUsage>>;
type BillingTimelinePage = Awaited<ReturnType<typeof browserActionClient.listBillingEvents>>;
type Purchases = Awaited<ReturnType<typeof browserActionClient.listBillingPurchases>>;
type Fulfillments = Awaited<ReturnType<typeof browserActionClient.listBillingFulfillments>>;


import { formatDateTime } from "@xsaas/saas-server/runtime/utils/formatting/format-date.ts";
import { formatPrice } from "@xsaas/saas-server/runtime/utils/formatting/format-price.ts";

import { CatalogCheckoutButton, CatalogCheckoutRecovery } from "@xsaas/saas-client/features/dashboard/billing/history/checkout-button.tsx";

type DateLocale = Parameters<typeof formatDateTime>[1];
interface HistoryQuery { [key: string]: string | undefined }

/** @aiPurpose Present effective rights, exact balances and original grant expiry. @aiUsage Receives already-authorized customer-safe facts from the billing client. */
export function BillingHistorySummary({ summary, workspaceName, locale }: { summary: BillingWorkspaceSummary; workspaceName: string; locale: DateLocale }) {
  const t = useMessages(clientBillingPlatformMessages);
  return <section className="flex flex-col gap-5">
    <div><p className="text-sm text-muted-foreground">{workspaceName}</p><h1 className="text-3xl font-bold">{t.title()}</h1><p className="mt-2 text-muted-foreground">{t.description()}</p></div>
    <div className="grid gap-5 lg:grid-cols-2">
      <Card><CardHeader><CardTitle>{t.entitlements()}</CardTitle></CardHeader><CardContent>
        {summary.entitlements.length === 0 && <p className="text-muted-foreground">{t.noEntitlements()}</p>}
        <dl className="flex flex-col gap-3">{summary.entitlements.map((item) => <div key={`${item.ref.id}@${item.ref.revision}`} className="flex items-center justify-between gap-4">
          <dt>{item.ref.id} <span className="text-xs text-muted-foreground">{t.revision({ revision: item.ref.revision })}</span></dt>
          <dd><Badge variant="secondary">{t.kind({ kind: item.kind })}{item.kind !== "feature" && ` · ${item.amount}`}</Badge></dd>
        </div>)}</dl>
      </CardContent></Card>
      <Card><CardHeader><CardTitle>{t.balances()}</CardTitle></CardHeader><CardContent>
        {summary.balances.length === 0 && <p className="text-muted-foreground">{t.empty()}</p>}
        <div className="flex flex-col gap-4">{summary.balances.map((balance) => <div key={JSON.stringify([balance.kind, balance.definition, balance.period])} className="flex flex-col gap-1">
          <p className="font-medium">{balance.definition.id} · {balance.unit}</p>
          <p>{t.available()}: {balance.available} · {t.reserved()}: {balance.held} · {t.consumed()}: {balance.consumed}</p>
          <p className="text-sm text-muted-foreground">{t.expires()}: {balance.nextExpiry === null ? t.never() : formatDateTime(balance.nextExpiry, locale)}</p>
        </div>)}</div>
      </CardContent></Card>
    </div>
    <Card><CardHeader><CardTitle>{t.grants()}</CardTitle></CardHeader><CardContent>
      {summary.grants.length === 0 && <p className="text-muted-foreground">{t.empty()}</p>}
      <div className="flex flex-col gap-3">{summary.grants.map((grant) => <div key={grant.id} className="flex flex-wrap items-center justify-between gap-3">
        <span>{grant.entitlementRef.id} · {grant.amount} <span className="text-xs text-muted-foreground">{grant.packageRef.id}@{grant.packageRef.revision}</span></span>
        <span className="flex items-center gap-3"><Badge variant="outline">{t.status({ status: grant.status })}</Badge><span className="text-sm text-muted-foreground">{t.expires()}: {grant.expiresAt === null ? t.never() : formatDateTime(grant.expiresAt, locale)}</span></span>
      </div>)}</div>
    </CardContent></Card>
  </section>;
}

/** @aiPurpose Filter one operation per row and expand its precise safe event timeline. @aiUsage Query cursors stay attached to their workspace and filters. */
export function BillingUsageHistory({ target, usage, events, query, locale }: {
  target: BillingTarget; usage: BillingUsagePage; events: BillingTimelinePage | null; query: HistoryQuery; locale: DateLocale;
}) {
  const t = useMessages(clientBillingPlatformMessages);
  return <section className="flex flex-col gap-4">
    <h2 className="text-xl font-semibold">{t.usage()}</h2>
    {/* oxlint-disable-next-line project/require-form-method-post -- These nonsecret history filters intentionally form a shareable URL. */}
    <form method="get" className="flex flex-wrap items-end gap-4">
      <input type="hidden" name="workspaceId" value={target.workspaceId} />
      <div className="flex flex-col gap-2"><Label htmlFor="billing-state">{t.stateFilter()}</Label><select id="billing-state" name="state" defaultValue={query.state ?? ""} className="h-10 rounded-md border bg-background px-3 text-sm">
        <option value="">{t.allStates()}</option>{["reserved", "started", "reconciliation_required", "committed", "released"].map((state) => <option key={state} value={state}>{t.status({ status: state })}</option>)}
      </select></div>
      <div className="flex flex-col gap-2"><Label htmlFor="billing-resource-kind">{t.resourceKind()}</Label><Input id="billing-resource-kind" name="resourceKind" maxLength={128} defaultValue={query.resourceKind} /></div>
      <div className="flex flex-col gap-2"><Label htmlFor="billing-resource-id">{t.resourceId()}</Label><Input id="billing-resource-id" name="resourceId" maxLength={128} defaultValue={query.resourceId} /></div>
      <div className="flex flex-col gap-2"><Label htmlFor="billing-from">{t.from()}</Label><Input id="billing-from" type="date" name="from" defaultValue={query.from?.slice(0, 10)} /></div>
      <div className="flex flex-col gap-2"><Label htmlFor="billing-until">{t.until()}</Label><Input id="billing-until" type="date" name="until" defaultValue={query.until?.slice(0, 10)} /></div>
      <Button type="submit">{t.apply()}</Button>
      <Link href={historyHref({ query: { workspaceId: target.workspaceId } })}>{t.reset()}</Link>
    </form>
    {usage.items.length === 0 ? <p className="text-muted-foreground">{t.empty()}</p> : <Table>
      <TableHeader><TableRow><TableHead>{t.operation()}</TableHead><TableHead>{t.stateFilter()}</TableHead><TableHead>{t.reserved()}</TableHead><TableHead>{t.consumed()}</TableHead><TableHead>{t.created()}</TableHead></TableRow></TableHeader>
      <TableBody>{usage.items.map((operation) => <TableRow key={operation.operationId}>
        <TableCell><Link className="underline underline-offset-4" href={historyHref({ query, changes: { operationId: operation.operationId, cursor: undefined, eventCursor: undefined } })}>{operation.businessOperation}</Link><p className="text-xs text-muted-foreground">{operation.operationId} · {operation.meter.id}@{operation.meter.revision}</p></TableCell>
        <TableCell><Badge variant="outline">{t.status({ status: operation.state })}</Badge></TableCell>
        <TableCell>{formatCharges(operation.charges)}</TableCell><TableCell>{formatCharges(operation.settledCharges)}</TableCell><TableCell>{formatDateTime(operation.createdAt, locale)}</TableCell>
      </TableRow>)}</TableBody>
    </Table>}
    {usage.nextCursor && <Link href={historyHref({ query, changes: { cursor: usage.nextCursor } })}>{t.next()}</Link>}
    {events && <Card><CardHeader><CardTitle>{t.timeline()}</CardTitle><CardDescription>{query.operationId}</CardDescription></CardHeader><CardContent>
      <ol aria-label={t.timeline()} className="flex flex-col gap-3">{events.items.map((event) => <li key={event.eventId} className="flex flex-wrap justify-between gap-3">
        <span><span className="block">{t.event({ type: event.type.split(".").at(-1) ?? event.type })}</span><span className="block text-sm text-muted-foreground">{event.change.kind === "usage" ? formatCharges(event.change.charges) : `${event.change.amount} ${event.change.unit}`}</span></span>
        <time dateTime={new Date(event.occurredAt).toISOString()}>{formatDateTime(event.occurredAt, locale)}</time>
      </li>)}</ol>
      {events.items.length === 0 && <p className="text-muted-foreground">{t.empty()}</p>}
      {events.nextCursor && <Link href={historyHref({ query, changes: { eventCursor: events.nextCursor } })}>{t.next()}</Link>}
    </CardContent></Card>}
  </section>;
}

/** @aiPurpose Keep payment and grant processing separate while offering configured Catalog sales. @aiUsage Readiness is local configuration only; no provider writes occur during render. */
export function BillingCommerceHistory({ target, purchases, fulfillments, query, locale, offers }: {
  target: BillingTarget; purchases: Purchases;
  fulfillments: Fulfillments; query: HistoryQuery; locale: DateLocale;
  offers: { product: ProductDefinition; readiness: ProductReadiness }[];
}) {
  const t = useMessages(clientBillingPlatformMessages);
  const promotionT = useMessages(clientPromotionCustomerMessages);
  return <section className="flex flex-col gap-5">
    {offers.length > 0 && <div className="flex flex-wrap gap-4">{offers.map(({ product, readiness }) => <Card key={`${product.id}@${product.revision}`}><CardHeader><CardTitle>{product.name}</CardTitle><CardDescription>
      {formatPrice({ amount: product.price.amountMinor, currency: product.price.currency, locale, trailingZeroes: true })} · {promotionT.checkoutPriceCadence({ interval: product.price.interval ?? "once" })}
      {Boolean(product.trialDays) && <span className="block">{promotionT.checkoutTrial({ days: product.trialDays ?? 0 })}</span>}
    </CardDescription></CardHeader><CardContent>
      <CatalogCheckoutButton target={target} productRef={{ id: product.id, revision: product.revision }} name={product.name} canStart={readiness.status === "ready"} />
    </CardContent></Card>)}</div>}
    <CatalogCheckoutRecovery target={target} offeredProducts={offers.map(({ product }) => ({ id: product.id, revision: product.revision }))} />
    <p className="text-sm text-muted-foreground">{t.pendingNotice()}</p>
    <div className="grid gap-5 lg:grid-cols-2">
      <Card><CardHeader><CardTitle>{t.purchases()}</CardTitle></CardHeader><CardContent>
        {purchases.items.length === 0 && <p className="text-muted-foreground">{t.empty()}</p>}
        <ul className="flex flex-col gap-3">{purchases.items.map((purchase) => <li key={purchase.id} className="flex flex-wrap items-center justify-between gap-3"><span>{purchase.productRef.id}@{purchase.productRef.revision} × {purchase.quantity}<span className="block text-xs text-muted-foreground">{formatDateTime(purchase.createdAt, locale)}</span></span><span className="flex flex-col items-end gap-1"><Badge variant="outline">{t.status({ status: purchase.status })}</Badge><span className="text-xs text-muted-foreground">{t.grantPending()}: {t.grantStatus({ status: purchase.fulfillmentStatus })}</span>{purchase.reviewRequired && <span className="text-xs text-muted-foreground">{t.reviewRequired()}</span>}</span></li>)}</ul>
        {purchases.nextCursor && <Link href={historyHref({ query, changes: { purchaseCursor: purchases.nextCursor } })}>{t.next()}</Link>}
      </CardContent></Card>
      <Card><CardHeader><CardTitle>{t.grantPending()}</CardTitle></CardHeader><CardContent>
        {fulfillments.items.length === 0 && <p className="text-muted-foreground">{t.empty()}</p>}
        <ul className="flex flex-col gap-3">{fulfillments.items.map((item) => <li key={item.id} className="flex flex-wrap items-center justify-between gap-3"><span>{item.packageRef.id}@{item.packageRef.revision}<span className="block text-xs text-muted-foreground">{t.expires()}: {item.expiresAt === null ? t.never() : formatDateTime(item.expiresAt, locale)}</span></span><Badge variant="outline">{t.grantStatus({ status: item.status })}</Badge></li>)}</ul>
        {fulfillments.nextCursor && <Link href={historyHref({ query, changes: { fulfillmentCursor: fulfillments.nextCursor } })}>{t.next()}</Link>}
      </CardContent></Card>
    </div>
  </section>;
}

function historyHref({ query, changes = {} }: { query: HistoryQuery; changes?: HistoryQuery }): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries({ ...query, ...changes })) {
    if (value) {
      params.set(key, value);
    }
  }
  return `/dashboard/billing/history?${params}`;
}

function formatCharges(charges: readonly { amount: number; unit: string }[]): string {
  return charges.length === 0 ? "0" : charges.map((charge) => `${charge.amount} ${charge.unit}`).join(" + ");
}
