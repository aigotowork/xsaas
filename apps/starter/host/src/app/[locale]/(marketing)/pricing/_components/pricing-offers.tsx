/** @aiPurpose Render published pricing offers and pass validated public catalog observations to the browser. */
import { publicSitePricingMessages, type PublicSitePricingMessages } from "@xsaas/app/generated/i18n/messages.ts";
import "server-only";

import { createApplicationCommerceAnalytics } from "@xsaas/saas-server/composition/analytics/commerce.ts";
import { ContinueIcon as ArrowRight } from "@xsaas/ui/assets/families/icons/navigation.ts";
import { ConfirmIcon as Check } from "@xsaas/ui/assets/families/icons/actions.ts";
import { Badge } from "@xsaas/ui/components/data-display/badge.tsx";
import { buttonVariants } from "@xsaas/ui/components/actions/button.tsx";
import { CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@xsaas/ui/components/data-display/card.tsx";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@xsaas/ui/components/data-display/table.tsx";
import type { Locale } from "@xsaas/app/config/i18n/config.ts";
import { Link } from "@xsaas/saas-vinext/i18n/navigation.ts";
import { getMessages } from "@xsaas/i18n/translator.ts";
import type { PublicPricingProduct } from "@xsaas/saas-server/modules/public-site/index.ts";
import { formatPrice } from "@xsaas/saas-server/runtime/utils/formatting/format-price.ts";
import { definitionKey } from "@xsaas/saas-server/modules/billing/catalog/index.ts";
import { createAnalyticsEvent } from "@xsaas/saas-server/modules/analytics/index.ts";
import type { BrowserAnalyticsItem } from "@xsaas/saas-server/modules/analytics/browser/index.ts";
import { PricingAnalyticsCard } from "./pricing-analytics-card";

/** @aiPurpose Compose published plans, comparison and add-ons for one cadence. @aiUsage Supply the public offer projection and URL locale. */
export async function PricingOffers({ products, interval, locale }: {
  products: PublicPricingProduct[];
  interval: "month" | "year";
  locale: Locale;
}) {
  const t = await getMessages({ locale, module: publicSitePricingMessages });
  const offers = products.filter(({ product, category }) =>
    product.kind === "subscription" && (product.price.interval === interval || category === "free"),
  );
  const plans = offers.filter(({ category }) => category !== "addon");
  const addons = offers.filter(({ category }) => category === "addon");
  return (
    <div className="flex min-w-0 flex-col gap-16">
      {plans.length > 0 && (
        <section aria-labelledby={`plans-${interval}`} className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
          <h2 id={`plans-${interval}`} className="sr-only">{t.plans()}</h2>
          {plans.map((offer) => <PricingCard key={definitionKey(offer.product)} offer={offer} locale={locale} />)}
        </section>
      )}
      {plans.length > 0 && <PricingComparison products={plans} locale={locale} interval={interval} />}
      {addons.length > 0 && (
        <section aria-labelledby={`addons-${interval}`} className="grid gap-6 lg:grid-cols-[0.8fr_1.2fr] lg:gap-12">
          <div className="flex flex-col gap-3">
            <p className="font-mono text-xs uppercase tracking-[0.2em] text-foreground">{t.addonsEyebrow()}</p>
            <h2 id={`addons-${interval}`} className="font-display text-3xl font-semibold tracking-tight">{t.addonsTitle()}</h2>
            <p className="max-w-md text-sm leading-7 text-muted-foreground">{t.addonsDescription()}</p>
          </div>
          <div className="grid gap-5">
            {addons.map((offer) => <PricingCard key={definitionKey(offer.product)} offer={offer} locale={locale} />)}
          </div>
        </section>
      )}
    </div>
  );
}

/** @aiPurpose Present a published offer with its matching purchase or contact action. @aiUsage Supply an offer from the public projection and its locale. */
export async function PricingCard({ offer, locale }: { offer: PublicPricingProduct; locale: Locale }) {
  const t = await getMessages({ locale, module: publicSitePricingMessages });
  const { product, category, benefits } = offer;
  const analytics = pricingAnalyticsItem({ offer, locale });
  return (
    <PricingAnalyticsCard analytics={analytics}>
      <span aria-hidden="true" className="absolute inset-x-0 top-0 h-px bg-edge/60" />
      <CardHeader>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <Badge variant="outline">{t.format(`categories.${category}`)}</Badge>
          {product.trialDays !== undefined && product.trialDays > 0 && (
            <Badge variant="secondary">{t.trial( { days: product.trialDays })}</Badge>
          )}
        </div>
        <CardTitle><h3>{product.name}</h3></CardTitle>
        <CardDescription>{offer.summary ?? t.offerDescription()}</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-1 flex-col gap-6">
        <OfferPrice offer={offer} locale={locale} messages={t} />
        {offer.description && <p className="text-sm leading-6 text-muted-foreground">{offer.description}</p>}
        <ul className="flex flex-col gap-4">
          {benefits.map((benefit) => (
            <li key={benefit.id} className="flex items-start gap-3 text-sm">
              <Check className="mt-0.5 size-4 shrink-0 text-edge" aria-hidden="true" />
              <span>
                <span className="block text-muted-foreground">{benefit.label}</span>
                <span className="mt-1 block font-medium">{benefit.value}</span>
                {benefit.detail && <span className="mt-1 block text-xs text-muted-foreground">{benefit.detail}</span>}
              </span>
            </li>
          ))}
        </ul>
        {(category === "addon" || category === "one_time") && (
          <p className="text-xs text-muted-foreground">{t.quantityLimit( { maximum: product.maximumQuantity })}</p>
        )}
      </CardContent>
      <OfferAction offer={offer} analytics={analytics} messages={t} />
    </PricingAnalyticsCard>
  );
}

function OfferPrice({ offer, locale, messages: t }: { offer: PublicPricingProduct; locale: Locale; messages: PublicSitePricingMessages }) {
  const { product, category } = offer;
  const isFree = category === "free";
  const period = isFree ? t.freePeriod() : product.kind === "one_time" ? t.once() : t.pricePeriod({ interval: product.price.interval ?? "month" });
  return (
    <div>
      <p className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
        <span className="font-display text-4xl font-semibold tracking-tight tabular-nums">
          {formatPrice({ amount: product.price.amountMinor, currency: product.price.currency, locale })}
        </span>
        <span className="text-sm text-muted-foreground">
          {period}
        </span>
      </p>
      {category === "addon" && <p className="mt-2 text-xs text-muted-foreground">{t.perUnit()}</p>}
      {!isFree && product.price.interval === "year" && <p className="mt-2 text-xs text-muted-foreground">{t.billedYearly()}</p>}
    </div>
  );
}

function OfferAction({ offer, analytics, messages: t }: { offer: PublicPricingProduct; analytics: BrowserAnalyticsItem | null; messages: PublicSitePricingMessages }) {
  const action = pricingAction({ offer, messages: t });
  return (
    <CardFooter className="flex flex-col items-stretch gap-3">
      <Link
        className={buttonVariants({ variant: action.variant })}
        href={action.href}
        data-analytics-cta={action.cta}
        data-analytics-placement={action.placement}
        data-analytics-select-item={analytics ? "" : undefined}
      >
        {action.label}
        <ArrowRight data-icon="inline-end" aria-hidden="true" />
      </Link>
      <p className="text-center text-xs leading-5 text-muted-foreground">
        {action.note}
      </p>
    </CardFooter>
  );
}

function pricingAction({ offer, messages: t }: { offer: PublicPricingProduct; messages: PublicSitePricingMessages }): PricingAction {
  if (offer.category === "free") {
    return { href: "/sign-up?redirect=%2Fdashboard", variant: "default", cta: "sign_up", placement: "pricing", label: t.startFree(), note: t.freeNote() };
  }
  if (offer.purchasable) {
    return { href: offer.category === "one_time" ? "/dashboard/billing/history" : "/dashboard/billing", variant: "default", label: t.reviewBilling(), note: t.checkoutNote() };
  }
  return { href: "/contact", variant: "outline", cta: "contact_sales", placement: "pricing", label: t.contactAction(), note: t.unavailableNote() };
}

async function PricingComparison({ products, locale, interval }: {
  products: PublicPricingProduct[];
  locale: Locale;
  interval: "month" | "year";
}) {
  const t = await getMessages({ locale, module: publicSitePricingMessages });
  const benefits = Array.from(new Map(products.flatMap((offer) => offer.benefits).map((benefit) => [benefit.id, benefit])).values());
  if (benefits.length === 0) {
    return null;
  }
  return (
    <div className="flex min-w-0 flex-col gap-6">
      <div className="flex flex-col gap-3">
        <h2 id={`compare-${interval}`} className="font-display text-3xl font-semibold tracking-tight">{t.comparisonTitle()}</h2>
        <p className="max-w-2xl text-sm leading-7 text-muted-foreground">{t.comparisonDescription()}</p>
      </div>
      <div role="region" aria-labelledby={`compare-${interval}`} tabIndex={0} className="min-w-0 overflow-x-auto rounded-lg border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
        <Table containerOverflow="visible">
          <caption className="sr-only">{t.comparisonTitle()}</caption>
          <TableHeader>
            <TableRow>
              <TableHead scope="col" className="min-w-48">{t.benefit()}</TableHead>
              {products.map(({ product }) => <TableHead key={definitionKey(product)} scope="col" className="min-w-32">{product.name}</TableHead>)}
            </TableRow>
          </TableHeader>
          <TableBody>
            {benefits.map((benefit) => (
              <TableRow key={benefit.id}>
                <TableHead scope="row">{benefit.label}</TableHead>
                {products.map((offer) => {
                  const value = offer.benefits.find((item) => item.id === benefit.id);
                  return <TableCell key={definitionKey(offer.product)}>{value?.value ?? t.notIncluded()}</TableCell>;
                })}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
      <p className="text-xs leading-6 text-muted-foreground">{t.scopeNote()}</p>
    </div>
  );
}

function pricingAnalyticsItem({ offer, locale }: { offer: PublicPricingProduct; locale: Locale }): BrowserAnalyticsItem | null {
  if (!offer.purchasable) {
    return null;
  }
  const { commerce } = createApplicationCommerceAnalytics();
  const catalog = commerce.getCatalogItem({ productId: offer.product.id, revision: offer.product.revision });
  if (!catalog) {
    return null;
  }
  const policy = commerce.policy;
  const digits = policy.currencyMinorUnits[catalog.currency];
  const event = createAnalyticsEvent({
    name: "view_item_list", source: "browser", policy,
    params: {
      currency: catalog.currency,
      items: [{ ...catalog.item, price: offer.product.price.amountMinor / 10 ** digits }],
      item_list_id: offer.category === "addon" ? "addons" : "pricing",
      app_locale: locale,
    },
  });
  return event?.name === "view_item_list" ? { params: event.params, currencyMinorUnits: { [catalog.currency]: digits } } : null;
}

interface PricingAction {
  href: string;
  variant: "default" | "outline";
  cta?: "sign_up" | "contact_sales";
  placement?: "pricing";
  label: string;
  note: string;
}
