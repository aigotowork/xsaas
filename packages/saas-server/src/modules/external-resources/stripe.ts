/** @aiPurpose Keep Stripe dashboard links bound to explicit current or historical account and mode. */
import type { ExternalResource, ExternalResourceInput, ResourceAction, StripeObjectKind, StripeObjectLinkInput } from "./contracts";
import { defineResource, parseIdentifier } from "./directory";

const STRIPE_ORIGIN = "https://dashboard.stripe.com";
const ACCOUNT_PATTERN = /^acct_[A-Za-z0-9]{1,128}$/;
const PRICE_KEY_PATTERN = /^STRIPE_PRICE_[A-Z0-9_]{1,128}$/;
const OBJECTS = {
  product: { pattern: /^prod_[A-Za-z0-9]{1,128}$/, path: "products" },
  price: { pattern: /^price_[A-Za-z0-9]{1,128}$/, path: "prices" },
  customer: { pattern: /^cus_[A-Za-z0-9]{1,128}$/, path: "customers" },
  subscription: { pattern: /^sub_[A-Za-z0-9]{1,128}$/, path: "subscriptions" },
  invoice: { pattern: /^in_[A-Za-z0-9]{1,128}$/, path: "invoices" },
  paymentIntent: { pattern: /^pi_[A-Za-z0-9]{1,128}$/, path: "payments" },
  checkoutSession: { pattern: /^cs_(test|live)_[A-Za-z0-9]{1,256}$/, path: "search" },
} satisfies Record<StripeObjectKind, { pattern: RegExp; path: string }>;

/** @aiPurpose Locate a Stripe object without consulting the current deployment. @aiUsage Pass the record's original ProviderScope; invalid identity returns null; Checkout uses exact-ID search. */
export function buildStripeObjectLink({ scope, kind, id }: StripeObjectLinkInput): ResourceAction | null {
  const base = dashboardBase(scope);
  const object = Object.hasOwn(OBJECTS, kind) ? OBJECTS[kind] : undefined;
  if (scope.provider !== "stripe" || !base || !object || !parseIdentifier({ value: id, pattern: object.pattern })) {
    return null;
  }
  if (kind === "checkoutSession") {
    return id.startsWith(`cs_${scope.mode}_`) ? { id: "overview", href: `${base}/search?query=${encodeURIComponent(id)}`, scope: "service", missingKeys: [] } : null;
  }
  return { id: "overview", href: `${base}/${object.path}/${encodeURIComponent(id)}`, scope: "resource", missingKeys: [] };
}

/** @aiPurpose Resolve current Stripe account navigation and declared price variable relationships. @aiUsage Internal resolver only; does not verify keys or provider access. */
export function resolveStripeResource(input: ExternalResourceInput["stripe"]): ExternalResource {
  const configuredAccountId = parseIdentifier({ value: input.accountId, pattern: ACCOUNT_PATTERN });
  const credentialAccountId = parseIdentifier({ value: input.credentialAccountId, pattern: ACCOUNT_PATTERN });
  const accountId = credentialAccountId ?? configuredAccountId;
  const base = dashboardBase({ accountId: accountId ?? undefined, mode: input.mode });
  const validMode = input.mode === "test" || input.mode === "live";
  const serviceBase = base ?? `${STRIPE_ORIGIN}${input.mode === "test" ? "/test" : ""}`;
  const missingKeys = [...(accountId ? [] : ["STRIPE_ACCOUNT_ID"]), ...(validMode ? [] : ["STRIPE_MODE"])];
  const resource = defineResource({
    kind: "stripe",
    target: { name: accountId, accountId, mode: validMode ? input.mode : null },
    configurationKeys: [...new Set(input.priceKeys.filter((key) => parseIdentifier({ value: key, pattern: PRICE_KEY_PATTERN })))].sort(),
    actions: [
      { id: "overview", href: serviceBase, scope: "service", missingKeys },
      { id: "prices", href: `${serviceBase}/products`, scope: "service", missingKeys },
      { id: "webhooks", href: `${serviceBase}/workbench/webhooks`, scope: "service", missingKeys },
    ],
  });
  return { ...resource, stripeIdentity: {
    source: credentialAccountId ? "credentials" : "configuration",
    configuredAccountId,
    expectedMode: input.expectedMode ?? null,
    conflict: Boolean((credentialAccountId && configuredAccountId && credentialAccountId !== configuredAccountId)
      || (input.expectedMode && input.expectedMode !== input.mode)),
  } };
}

function dashboardBase({ accountId, mode }: { accountId?: string; mode: string }): string | null {
  const account = parseIdentifier({ value: accountId, pattern: ACCOUNT_PATTERN });
  if (!account || (mode !== "test" && mode !== "live")) {
    return null;
  }
  return `${STRIPE_ORIGIN}/${encodeURIComponent(account)}${mode === "test" ? "/test" : ""}`;
}
