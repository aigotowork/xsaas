import type Stripe from "stripe";

export interface SandboxBrowserInput {
  runId: string;
  accountId: string;
  mode: "test";
  apiVersion: string;
  product: {
    id: string;
    revision: number;
    kind: "one_time" | "subscription";
    productId: string;
    priceId: string;
    amountMinor: number;
    currency: string;
    interval: "month" | "year" | null;
  };
}

export interface SandboxBrowserReceipt extends SandboxBrowserInput {
  schemaVersion: 1;
  campaign: { campaignId: string; revision: number; ruleKey: string };
  resources: Array<{
    kind: "coupon" | "promotion_code";
    operationId: string;
    requestKey: string;
    providerIdempotencyKey: string;
    providerObjectId: string;
    parentOperationId: string | null;
  }>;
  purchase: {
    purchaseId: string;
    requestKey: string;
    checkoutSessionId: string;
    providerIdempotencyKey: string | null;
    discount: { resourceOperationId: string; couponId: string; promotionCodeId: string };
  };
  stage: "checkout_created";
  paymentEvidence: "not_collected";
}

export interface SandboxEventEvidence {
  schemaVersion: 1;
  runId: string;
  accountId: string;
  mode: "test";
  apiVersion: string;
  product: SandboxBrowserInput["product"];
  purchaseId: string | null;
  checkoutSessionId: string | null;
  paymentEvidence: "paid" | "provider_only";
  originalEventIds: string[];
  delivery: {
    eventId: string;
    received: boolean;
    forwardStatuses: number[];
  };
  localEvidence: {
    paymentFactEventIds: string[];
    sourceIds: string[];
    fulfillmentIds: string[];
    grantIds: string[];
    rewardIds: string[];
    refundEventIds: string[];
    reversalIds: string[];
  };
  paymentObservation: null | {
    eventId: string;
    paymentId: string;
    paymentIntentId: string | null;
    invoiceId: string | null;
    subscriptionId: string | null;
    providerPaymentStatus: string;
    providerActual: SandboxObservedAmounts;
    nativeActual: SandboxObservedAmounts;
    quoteComparison: {
      expectedDiscountMinor: number;
      actualDiscountMinor: number | null;
      deltaMinor: number | null;
      matches: boolean;
    };
  };
  subscription: null | {
    testClockId: string;
    customerId: string;
    subscriptionId: string;
    firstInvoiceId: string;
    renewalInvoiceId: string;
    product: SandboxBrowserInput["product"];
  };
}

export interface SandboxObservedAmounts {
  currency: string | null;
  grossMinor: number | null;
  discountMinor: number | null;
  taxMinor: number | null;
  totalMinor: number | null;
  cashPaidMinor: number | null;
}

export const STRIPE_SANDBOX_API_VERSION: string;
export function readBrowserInput(args?: {
  path?: string;
  expectedAccountId?: string;
  expectedApiVersion?: string;
  repoRoot?: string;
  nativeContext?: unknown;
  stripe?: Stripe;
}): Promise<SandboxBrowserInput>;
export function verifyProviderPrice(args: {
  stripe: Stripe;
  expectedAccountId: string;
  priceId: string;
  expected?: { productId?: string; amountMinor?: number; currency?: string; interval?: "month" | "year" | null };
}): Promise<{
  accountId: string;
  mode: "test";
  productId: string;
  priceId: string;
  amountMinor: number;
  currency: string;
  interval: "month" | "year" | null;
}>;
export function verifyProviderBinding(args: { input: SandboxBrowserInput; stripe: Stripe; expectedAccountId: string }): ReturnType<typeof verifyProviderPrice>;
export function createStripeSandboxClient(args?: { secretKey?: string; expectedAccountId?: string; apiVersion?: string }): Stripe;
export function writeBrowserReceipt(args: { path?: string; value: unknown }): Promise<{ path: string }>;
export function readBrowserReceipt(args?: { path?: string; expectedAccountId?: string }): Promise<SandboxBrowserReceipt>;
export function readEventEvidence(args?: { path?: string; expectedAccountId?: string }): Promise<SandboxEventEvidence>;
export function parseEventEvidence(args: { value: unknown }): SandboxEventEvidence;
export function writeEventEvidence(args: { path?: string; value: unknown }): Promise<{ path: string }>;
