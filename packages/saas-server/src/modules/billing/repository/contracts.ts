/** @aiPurpose Declare semantic Billing persistence capabilities without exposing database records. */
import type { BillingSourceAsset, TeamBillingRiskRecord } from "@xsaas/saas-server/modules/billing/model/index.ts";
import type { TrustedPaymentSnapshot, TrustedPaymentReader } from "@xsaas/saas-server/modules/billing/commerce/facts/contracts.ts";
import type { BillingTarget } from "@xsaas/saas-server/modules/billing/catalog/contracts.ts";
import type { BillingEventWrite } from "@xsaas/saas-server/modules/billing/ledger/contracts.ts";
import type { Fulfillment, GrantEffect } from "@xsaas/saas-server/modules/billing/fulfillment/contracts.ts";
import type { BillingCommand, GrantSourceInput, BalanceCharge, UsageOperation, LedgerResult, PageInput } from "@xsaas/saas-server/modules/billing/ledger/contracts.ts";
import type { GrantSnapshot, BucketSnapshot, OperationSnapshot, LedgerBalanceSnapshot, BucketDelta, BillingHistoryItems, BillingHistoryPosition } from "@xsaas/saas-server/modules/billing/model/index.ts";
import type { PurchaseSnapshot, PaymentFactReceipt, CheckoutLink } from "@xsaas/saas-server/modules/billing/model/index.ts";
import type { CheckoutDiscountAdmission } from "@xsaas/saas-server/modules/promotion/discounts/checkout/contracts.ts";
import type { StartCheckoutInput, PaymentBinding, ProviderScope } from "@xsaas/saas-server/modules/billing/commerce/contracts.ts";
import type { LegacyBillingTeam } from "@xsaas/saas-server/modules/billing/entitlements/contracts.ts";
import type { SubscriptionTeam, SubscriptionProjection } from "@xsaas/saas-server/modules/billing/model/index.ts";
import type { PaymentHistoryState, PaymentHistoryCheckpoint, BillingOwnerTeam } from "@xsaas/saas-server/modules/billing/model/index.ts";
import type { BillingQueryInput, BillingQueryPage } from "@xsaas/saas-server/modules/billing/queries/contracts.ts";
import type { PurchaseQueryInput, PurchaseQueryRecord, PaymentFactQueryInput, PaymentFactQueryRecord, FulfillmentQueryInput, FulfillmentQueryRecord, FulfillmentAttemptQueryInput, SubscriptionQueryInput, SubscriptionQueryRecord, BillingObjectLookupInput, BillingObjectReference } from "@xsaas/saas-server/modules/billing/queries/commerce-contracts.ts";
import type { AssetWorkspaceQueryInput, AssetWorkspace } from "@xsaas/saas-server/modules/billing/queries/assets/contracts.ts";
import type { OperationQueryInput, OperationLookupInput } from "@xsaas/saas-server/modules/billing/queries/operations/contracts.ts";
import type { AllocationQueryInput, OperationAllocation } from "@xsaas/saas-server/modules/billing/queries/allocations/contracts.ts";
import type { BillingExceptionQuery, BillingException } from "@xsaas/saas-server/modules/billing/queries/exceptions/contracts.ts";
import type { ExceptionRule } from "@xsaas/saas-server/modules/billing/queries/exceptions/selector.ts";
import type { BillingReviewCommand, BillingReviewRecord, BillingReviewObject, BillingReviewSubject } from "@xsaas/saas-server/modules/billing/queries/reviews/contracts.ts";
import type { BillingReviewQuery } from "@xsaas/saas-server/modules/billing/schemas/console/workbench.ts";
import type { BillingAuditQuery } from "@xsaas/saas-server/modules/billing/schemas/console/workbench.ts";
import type { GrantRecord } from "@xsaas/saas-server/modules/billing/ledger/contracts.ts";
import type { BillingAuditRecord } from "@xsaas/saas-server/modules/billing/model/index.ts";
import type { PaymentFact, Purchase } from "@xsaas/saas-server/modules/billing/commerce/contracts.ts";

/** @aiPurpose Read the original grant assets for trusted Promotion projections. @aiUsage Results retain grant identity and treat absent credit buckets as zero reversal. */
export interface BillingSourceAssetRepo {
  listPromotionSourceAssets(input: { rewardIds: readonly string[] }): Promise<BillingSourceAsset[]>;
}

/** @aiPurpose Supply local team subscription risk facts for authorized staff operations. @aiUsage Missing team and absent subscription remain distinct results. */
export interface TeamBillingRepo {
  findRiskTeam(input: { teamId: string }): Promise<TeamBillingRiskRecord | undefined>;
  findSubscriptionId(input: { teamId: string }): Promise<string | null | undefined>;
}

/** @aiPurpose Persist immutable payment evidence and bound trusted source reads. @aiUsage Snapshot completeness and provider-history coverage remain distinct facts. */
export interface BillingPaymentFactsRepo extends TrustedPaymentReader {
  persistSnapshot(input: { snapshot: TrustedPaymentSnapshot; now: number }): Promise<void>;
}

export interface BillingCommerceRepo {
  reviews: BillingReviewRepo;
  queries: BillingStaffQueriesRepo;
  providerFacts: BillingProviderFactsRepo;
  entitlements: BillingEntitlementRepo;
  orderSnapshots: PurchaseOrderSnapshotRepo;
  checkout: BillingCheckoutRepo;
  payments: BillingPaymentsRepo;
  ledger: BillingLedgerRepo;
  fulfillment: BillingFulfillmentRepo;
  paymentFacts: BillingPaymentFactsRepo;
  analyticsSources: BillingAnalyticsSourcesRepo;
  sourceAssets: BillingSourceAssetRepo;
}

export interface BillingAnalyticsFact {
  accountId: string;
  id: string;
  occurredAt: number;
  fact: PaymentFact;
  purchase: Purchase;
}

export interface BillingAnalyticsCheckout {
  accountId: string;
  purchase: Purchase;
  updatedAt: number;
}

export interface BillingAnalyticsSourcesRepo {
  listPaymentFacts(input: { scope: { mode: "live" | "test"; accountId?: string }; since: number; until: number; limit: number; cursor: { occurredAt: number; id: string } | null }): Promise<BillingAnalyticsFact[]>;
  listCheckouts(input: { scope: { mode: "live" | "test"; accountId?: string }; since: number; until: number; limit: number; cursor: { occurredAt: number; id: string } | null }): Promise<BillingAnalyticsCheckout[]>;
  readOriginals(input: { purchaseId: string; coverageKey: string; limit: number }): Promise<{ purchaseId: string; fact: PaymentFact }[]>;
}

export interface BillingFulfillmentAttempt {
  id: string;
  actorId: string;
  reason: string;
  endedAt: number | null;
}

export interface BillingFulfillmentRepo {
  readReceipt(input: { scopeKey: string; requestKey: string }): Promise<{ parameters: string } | undefined>;
  saveReceipt(input: { target: BillingTarget; scopeKey?: string; requestKey: string; parameters: string; now: number }): Promise<void>;
  listSource(input: { sourceId: string }): Promise<Fulfillment[]>;
  listSourceGrantIds(input: { sourceId: string; target: BillingTarget }): Promise<{ grantId: string }[]>;
  ensureEffect(input: { effect: GrantEffect; status: "scheduled" | "pending"; now: number; event: BillingEventWrite }): Promise<Fulfillment | null>;
  changeSourceEffect(input: { fulfillmentId: string; status: "blocked" | "canceled"; code?: string | null; now: number; event: BillingEventWrite }): Promise<void>;
  beginAttempt(input: { fulfillmentId: string; requestKey: string; actorId: string; reason: string; now: number }): Promise<BillingFulfillmentAttempt | undefined>;
  claimEffect(input: { fulfillmentId: string; now: number }): Promise<boolean>;
  finishAttempt(input: { fulfillmentId: string; attemptId: string; status: "succeeded" | "blocked" | "retry_wait"; code: string | null; grantId: string | null; nextAttemptAt: number | null; now: number; event: BillingEventWrite }): Promise<void>;
  get(input: { workspaceId: string; fulfillmentId: string }): Promise<Fulfillment | null>;
  list(input: { workspaceId: string; target?: BillingTarget; status?: Fulfillment["status"]; from?: number; until?: number; limit: number; after: { time: number; id: string } | null }): Promise<(Fulfillment & { createdAt: number })[]>;
  listDue(input: { target?: BillingTarget; now: number; limit: number }): Promise<{ id: string; workspaceId: string }[]>;
}


/** Atomic Ledger intents are financial operations, never SQL or query-builder callbacks. */
export type BillingLedgerIntent =
  | { kind: "sourceRecorded"; sourceRecordId: string; input: GrantSourceInput; parameters: string; now: number }
  | { kind: "sourceFundingFence"; input: GrantSourceInput }
  | { kind: "balanceLocked"; target: BillingTarget; charge: BalanceCharge; balanceId: string; version: number | null }
  | { kind: "grantIssued"; grant: GrantSnapshot }
  | { kind: "grantRevoked"; target: BillingTarget; grantId: string; version: number; revokedAt: number | null; requireUnrevoked?: boolean }
  | { kind: "bucketFunded"; bucket: BucketSnapshot }
  | { kind: "bucketChanged"; input: BillingCommand; bucket: BucketSnapshot; delta: BucketDelta }
  | { kind: "ledgerEntry"; input: BillingCommand; bucketId: string; delta: BucketDelta; eventId: string; now: number; operationId: string | null }
  | { kind: "event"; event: BillingEventWrite }
  | { kind: "operationCreated"; operation: OperationSnapshot }
  | { kind: "operationChanged"; value: UsageOperation; version: number }
  | { kind: "allocationReserved"; allocationId: string; operationId: string; bucketId: string; amount: number; consumed: number; extend?: boolean }
  | { kind: "allocationSettled"; operationId: string; bucketId: string; consumed: number }
  | { kind: "sourceReversalState"; requestKey: string; previous: string; parameters: string }
  | { kind: "sourceClosed"; target: BillingTarget; sourceId: string; now: number };

export interface BillingLedgerRepo {
  readCommand(input: { target: BillingTarget; requestKey: string }): Promise<{ method: string; input: BillingCommand; result: LedgerResult<unknown> } | null>;
  commitCommand(input: { method: string; input: BillingCommand; result: LedgerResult<unknown>; intents: BillingLedgerIntent[]; now: number }): Promise<"committed" | "conflict">;
  loadBalances(input: { target: BillingTarget; charges: BalanceCharge[]; now: number; operationId?: string; grantId?: string; funding?: boolean }): Promise<LedgerBalanceSnapshot>;
  readGrant(input: { target: BillingTarget; grantId: string }): Promise<GrantSnapshot | null>;
  readOperation(input: { target: BillingTarget; operationId?: string; requestKey?: string }): Promise<OperationSnapshot | null>;
  readSource(input: { target: BillingTarget; sourceKey: string }): Promise<{ parameters: string; grants: GrantSnapshot[] } | null>;
  isSourceFundingOpen(input: { command: GrantSourceInput }): Promise<boolean>;
  readPromotionRecipient(input: { target: BillingTarget; expectedUserId?: string }): Promise<{ ready: number; bannedAt: number | null } | null>;
  readSourceState(input: { requestKey: string }): Promise<{ parameters: string } | null>;
  listSourceGrants(input: { target: BillingTarget; sourceId: string }): Promise<GrantSnapshot[]>;
  listSourceBuckets(input: { target: BillingTarget; sourceId: string }): Promise<BucketSnapshot[]>;
  readBalanceFacts(input: { target: BillingTarget }): Promise<{ buckets: BucketSnapshot[]; grants: GrantSnapshot[] }>;
  readHistory<K extends keyof BillingHistoryItems>(input: { kind: K; filter: PageInput; after: BillingHistoryPosition | null; limit: number }): Promise<{ item: BillingHistoryItems[K]; position: number; id: string }[]>;
  getBookmark(): string | null;
}


export interface BillingCheckoutRepo {
  readByRequest(input: { target: BillingTarget; requestKey: string }): Promise<PurchaseSnapshot | null>;
  getPurchase(input: { purchaseId: string; target?: BillingTarget }): Promise<PurchaseSnapshot | null>;
  createPurchase(input: { command: StartCheckoutInput; binding: PaymentBinding; discountSnapshot: Purchase["discountSnapshot"]; scope: ProviderScope; customerId: string | null; now: number }): Promise<string | undefined>;
  readAdmission(input: { purchase: PurchaseSnapshot }): Promise<CheckoutDiscountAdmission | null>;
  linkCheckout(input: { purchase: PurchaseSnapshot; admission: CheckoutDiscountAdmission | null; link: CheckoutLink; now: number }): Promise<PurchaseSnapshot | null>;
  listPurchases(input: { target: BillingTarget; limit: number; after: { time: number; id: string } | null }): Promise<PurchaseSnapshot[]>;
  listPurchaseFacts(input: { purchaseIds: string[] }): Promise<PaymentFactReceipt[]>;
  listDeliveries(input: { purchaseIds: string[] }): Promise<{ sourceId: string; status: string }[]>;
  paymentSummary(input: { purchase: PurchaseSnapshot }): Promise<{ count: number; unprocessed: number; paymentIntentId: string | null }>;
  readRecoveryReceipt(input: { requestKey: string }): Promise<{ parameters: string; target: BillingTarget } | null>;
  saveRecovery(input: { target: BillingTarget; requestKey: string; parameters: string; purchase: PurchaseSnapshot; admission: CheckoutDiscountAdmission | null; link: CheckoutLink; event: BillingEventWrite; now: number }): Promise<void>;
}
export interface BillingPaymentsRepo {
  findPurchase(input: { fact: PaymentFact }): Promise<PurchaseSnapshot | null>;
  intake(input: { purchaseId: string; fact: PaymentFact; event: BillingEventWrite; now: number }): Promise<PaymentFactReceipt | null>;
  listCoverage(input: { purchaseId: string; coverageKey: string }): Promise<PaymentFactReceipt[]>;
  projectPurchase(input: { purchaseId: string; fact: PaymentFact; cancelAt: number | null; now: number }): Promise<PurchaseSnapshot>;
  listDue(input: { target?: BillingTarget; now: number; limit: number }): Promise<PaymentFact[]>;
  markProcessed(input: { factId: string; now: number }): Promise<void>;
  deferFact(input: { factId: string; nextAttemptAt: number; resetProcessed?: boolean }): Promise<void>;
  cancelFutureEffects(input: { purchaseId: string; cancelAt: number; now: number }): Promise<void>;
  cancelEffect(input: { fulfillmentId: string; code: string; now: number }): Promise<void>;
}


export interface BillingEntitlementRepo {
  readLegacyTeam(input: { workspaceId: string }): Promise<LegacyBillingTeam | null>;
  listPaidPurchases(input: { target: BillingTarget }): Promise<{ purchase: Purchase; facts: PaymentFact[] }[]>;
}
export interface PurchaseOrderSnapshotRepo {
  load(input: { purchases: readonly Purchase[] }): Promise<{ snapshots: TrustedPaymentSnapshot[]; complete: boolean }>;
}

export interface BillingSubscriptionRepo {
  findTeam(input: { teamId: string } | { customerId: string }): Promise<SubscriptionTeam | undefined>;
  claimSubscription(input: { teamId: string; subscriptionId: string }): Promise<boolean>;
  releaseSubscription(input: { teamId: string; subscriptionId: string }): Promise<void>;
  claimCustomer(input: { teamId: string; customerId: string }): Promise<string | null>;
  trialFacts(input: { teamId: string; userId: string }): Promise<{ teamExists: boolean; teamUsedAt: Date | null; userUsedAt: Date | null; reserved: boolean }>;
  markUserTrialUsed(input: { userId: string; now: Date }): Promise<void>;
  saveProjection(input: { teamId: string; subscriptionId: string; projection: SubscriptionProjection }): Promise<boolean>;
}

export interface BillingProviderFactsRepo {
  findPurchase(input: { scope: ProviderScope; subscriptionId?: string; sessionId?: string; purchaseId?: string }): Promise<PurchaseSnapshot | null>;
  findOwnerTeam(input: { workspaceId: string } | { customerId: string } | { buyerId: string }): Promise<BillingOwnerTeam | null>;
  listAdmissions(input: { providerObjectId: string }): Promise<CheckoutDiscountAdmission[]>;
  listPaidFacts(input: { purchaseId: string }): Promise<PaymentFactReceipt[]>;
  listReversalFacts(input: { scope: ProviderScope; paymentIntentId: string; invoiceIds: string[]; limit: number }): Promise<PaymentFactReceipt[]>;
  readHistory(input: { buyerId: string; scope: ProviderScope }): Promise<PaymentHistoryState | null>;
  listBuyerCustomers(input: { workspaceId: string; scope: ProviderScope; limit: number }): Promise<{ customerId: string | null }[]>;
  initializeHistory(input: { history: PaymentHistoryState; restart: boolean }): Promise<void>;
  checkpointHistory(input: { expected: PaymentHistoryState; checkpoint: PaymentHistoryCheckpoint }): Promise<void>;
}


export interface BillingStaffQueriesRepo {
  listPurchases(input: { input: PurchaseQueryInput; now: number }): Promise<BillingQueryPage<PurchaseQueryRecord>>;
  listPaymentFacts(input: { input: PaymentFactQueryInput; now: number }): Promise<BillingQueryPage<PaymentFactQueryRecord>>;
  listFulfillments(input: { input: FulfillmentQueryInput; relation: { keys: string[]; limitations: string[] } | null; now: number }): Promise<BillingQueryPage<Omit<FulfillmentQueryRecord, "phase">>>;
  listAttempts(input: { input: FulfillmentAttemptQueryInput; now: number }): Promise<BillingQueryPage<Fulfillment["attempts"][number] & { reason: string }>>;
  readEffectPayment(input: { input: FulfillmentQueryInput }): Promise<{ purchase: Purchase; paid: PaymentFact | null } | null>;
  listSubscriptions(input: { input: SubscriptionQueryInput; now: number }): Promise<BillingQueryPage<SubscriptionQueryRecord>>;
  lookupLocal(input: { input: BillingObjectLookupInput; now: number }): Promise<BillingQueryPage<BillingObjectReference>>;
  findWorkspaces(input: { input: AssetWorkspaceQueryInput; now: number }): Promise<BillingQueryPage<AssetWorkspace>>;
  listGrants(input: { input: BillingQueryInput; now: number }): Promise<BillingQueryPage<GrantRecord>>;
  listOperations(input: { input: OperationQueryInput; now: number }): Promise<BillingQueryPage<UsageOperation>>;
  getOperation(input: { input: OperationLookupInput }): Promise<UsageOperation | null>;
  listAllocations(input: { input: AllocationQueryInput; now: number }): Promise<BillingQueryPage<OperationAllocation>>;
  listExceptions(input: { input: BillingExceptionQuery; rule: ExceptionRule; now: number }): Promise<BillingQueryPage<BillingException>>;
  listAudit(input: { input: BillingAuditQuery; now: number }): Promise<BillingQueryPage<BillingAuditRecord>>;
}

export interface BillingReviewReceipt { parameters: string; record: BillingReviewRecord }
export interface BillingReviewRepo {
  readCommand(input: { actorId: string; requestKey: string }): Promise<BillingReviewReceipt | null>;
  append(input: { command: BillingReviewCommand; actorId: string; target: BillingTarget; parameters: string; now: number }): Promise<void>;
  hasLinkedAction(input: { command: BillingReviewCommand; object: BillingReviewObject }): Promise<boolean>;
  getObject(input: { subject: BillingReviewSubject }): Promise<BillingReviewObject | null>;
  list(input: { input: BillingReviewQuery; now: number }): Promise<BillingQueryPage<BillingReviewRecord>>;
}
