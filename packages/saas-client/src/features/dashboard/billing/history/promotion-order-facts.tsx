"use client";
/** @aiPurpose Present frozen checkout expectations and separate actual payment facts without inferred totals. */


import { Badge } from "@xsaas/ui/components/data-display/badge.tsx";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@xsaas/ui/components/data-display/card.tsx";
import type { Locale } from "@xsaas/app/config/i18n/config.ts";
import { useMessages } from "@xsaas/i18n/client.ts";
import { clientPromotionCustomerordersMessages, type ClientPromotionCustomerordersMessages as OrderTranslator } from "@xsaas/app/generated/i18n/messages.ts";
import type { browserActionClient } from "@xsaas/app/generated/browser/client.ts";
type Purchases = Awaited<ReturnType<typeof browserActionClient.listBillingPurchases>>;
type PurchaseOrderFacts = NonNullable<Purchases["items"][number]["orderFacts"]>;
type PurchaseOrderPayment = PurchaseOrderFacts["payments"][number];

import { formatDateTime } from "@xsaas/saas-server/runtime/utils/formatting/format-date.ts";
import { formatPrice } from "@xsaas/saas-server/runtime/utils/formatting/format-price.ts";

/** @aiPurpose Show monetary facts already loaded for this authorized purchase page. @aiUsage This component performs no store/provider reads and never sums subscription payments. */
export function PromotionOrderFacts({ purchases, locale }: {
  purchases: Purchases;
  locale: Locale;
}) {
  const t = useMessages(clientPromotionCustomerordersMessages);
  if (purchases.items.length === 0) {
    return null;
  }
  return <Card>
    <CardHeader><CardTitle><h2>{t.title()}</h2></CardTitle><CardDescription>{t.description()}</CardDescription></CardHeader>
    <CardContent className="flex flex-col gap-4">
      {purchases.items.map((purchase) => <details key={purchase.id}>
        <summary className="cursor-pointer break-all text-sm font-medium">{purchase.productRef.id}@{purchase.productRef.revision} · {purchase.id}</summary>
        {purchase.orderFacts ? <OrderFacts facts={purchase.orderFacts} locale={locale} t={t} /> : <p>{t.unrecorded()}</p>}
      </details>)}
    </CardContent>
  </Card>;
}

function OrderFacts({ facts, locale, t }: { facts: PurchaseOrderFacts; locale: Locale; t: OrderTranslator }) {
  const expected = facts.expected;
  return <div className="mt-4 flex flex-col gap-5">
    <Badge variant="outline">{t.completeness[facts.completeness]()}</Badge>
    <section className="flex flex-col gap-2">
      <h3 className="text-sm font-medium">{t.expected()}</h3>
      {expected ? <dl className="grid grid-cols-1 gap-3 text-sm sm:grid-cols-3">
        <OrderAmount label={t.gross()} amount={expected.grossMinor} currency={expected.currency} locale={locale} t={t} />
        <OrderAmount label={t.discount()} amount={expected.discountMinor} currency={expected.currency} locale={locale} t={t} />
        <OrderAmount label={t.beforeTax()} amount={expected.totalBeforeTaxMinor} currency={expected.currency} locale={locale} t={t} />
      </dl> : <p className="text-sm text-muted-foreground">{t.unrecorded()}</p>}
    </section>
    <section className="flex flex-col gap-3">
      <h3 className="text-sm font-medium">{t.actual()}</h3>
      {facts.payments.length === 0 && <p className="text-sm text-muted-foreground">{t.noPayments()}</p>}
      {facts.payments.map((payment) => <PaymentFacts key={payment.paymentId} payment={payment} locale={locale} t={t} />)}
    </section>
  </div>;
}

function PaymentFacts({ payment, locale, t }: { payment: PurchaseOrderPayment; locale: Locale; t: OrderTranslator }) {
  const { currency } = payment;
  return <section className="flex flex-col gap-3 rounded-lg border p-4">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h4 className="break-all text-sm font-medium">{payment.paymentId}</h4>
      <Badge variant="outline">{t.paymentState[payment.state]()}</Badge>
    </div>
    <div className="flex flex-wrap gap-2">
      <Badge variant="secondary">{t.discountState[payment.discountState]()}</Badge>
      <Badge variant="outline">{t.comparison[payment.comparison]()}</Badge>
      {payment.completeness === "review" && <Badge variant="outline">{t.completeness.review()}</Badge>}
      {payment.disputed && <Badge variant="outline">{t.disputed()}</Badge>}
    </div>
    {payment.paidAt !== null && <p className="text-xs text-muted-foreground">{t.paidAt()}: {formatDateTime(payment.paidAt, locale)}</p>}
    <dl className="grid grid-cols-2 gap-3 text-sm lg:grid-cols-4">
      <OrderAmount label={t.gross()} amount={payment.grossMinor} currency={currency} locale={locale} t={t} />
      <OrderAmount label={t.discount()} amount={payment.discountMinor} currency={currency} locale={locale} t={t} />
      <OrderAmount label={t.tax()} amount={payment.taxMinor} currency={currency} locale={locale} t={t} />
      <OrderAmount label={t.total()} amount={payment.totalMinor} currency={currency} locale={locale} t={t} />
      <OrderAmount label={t.credit()} amount={payment.creditMinor} currency={currency} locale={locale} t={t} />
      <OrderAmount label={t.cash()} amount={payment.cashPaidMinor} currency={currency} locale={locale} t={t} />
      <OrderAmount label={t.refund()} amount={payment.refundedMinor} currency={currency} locale={locale} t={t} />
    </dl>
  </section>;
}

function OrderAmount({ label, amount, currency, locale, t }: { label: string; amount: number | null; currency: string | null; locale: Locale; t: OrderTranslator }) {
  let value = t.unrecorded();
  if (amount !== null) {
    if (currency === null) {
      value = t.minorUnits({ amount: new Intl.NumberFormat(locale).format(amount) });
    } else {
      value = formatPrice({ amount, currency, locale, trailingZeroes: true });
    }
  }
  return <div><dt className="text-muted-foreground">{label}</dt><dd>{value}</dd></div>;
}
