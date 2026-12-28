import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { resolveApplicationContext } from "../../application/context.mjs";
import Stripe from "stripe";

export const STRIPE_SANDBOX_API_VERSION = "2026-08-26.dahlia";

const INPUT_KEYS = ["runId", "accountId", "mode", "apiVersion", "product"];
const PRODUCT_KEYS = ["id", "revision", "kind", "productId", "priceId", "amountMinor", "currency", "interval"];
const RECEIPT_KEYS = [...INPUT_KEYS, "schemaVersion", "campaign", "resources", "purchase", "stage", "paymentEvidence"];
const RESOURCE_KEYS = ["kind", "operationId", "requestKey", "providerIdempotencyKey", "providerObjectId", "parentOperationId"];
const EVENT_EVIDENCE_KEYS = ["schemaVersion", "runId", "accountId", "mode", "apiVersion", "product", "purchaseId", "checkoutSessionId", "paymentEvidence", "originalEventIds", "delivery", "localEvidence", "paymentObservation", "subscription"];
const LOCAL_EVIDENCE_KEYS = ["paymentFactEventIds", "sourceIds", "fulfillmentIds", "grantIds", "rewardIds", "refundEventIds", "reversalIds"];
const DELIVERY_KEYS = ["eventId", "received", "forwardStatuses"];
const PAYMENT_OBSERVATION_KEYS = ["eventId", "paymentId", "paymentIntentId", "invoiceId", "subscriptionId", "providerPaymentStatus", "providerActual", "nativeActual", "quoteComparison"];
const PAYMENT_AMOUNT_KEYS = ["currency", "grossMinor", "discountMinor", "taxMinor", "totalMinor", "cashPaidMinor"];

function parseBrowserInput({ value }) {
  const input = objectWithKeys({ value, keys: INPUT_KEYS, code: "browser_input_shape_invalid" });
  const product = objectWithKeys({ value: input.product, keys: PRODUCT_KEYS, code: "browser_input_product_invalid" });
  requireMatch({ value: input.runId, pattern: /^[a-z0-9][a-z0-9-]{0,63}$/, code: "run_id_invalid" });
  requireMatch({ value: input.accountId, pattern: /^acct_[A-Za-z0-9]+$/, code: "account_id_invalid" });
  requireMatch({ value: input.mode, pattern: /^test$/, code: "provider_mode_not_test" });
  requireMatch({ value: input.apiVersion, pattern: /^[0-9]{4}-[0-9]{2}-[0-9]{2}\.[a-z]+$/, code: "api_version_invalid" });
  if (input.apiVersion !== STRIPE_SANDBOX_API_VERSION) {
    fail({ code: "api_version_mismatch" });
  }
  validateProduct({ product });
  return input;
}

export async function readBrowserInput({
  path = process.env.PROMOTION_STRIPE_SANDBOX_BROWSER_INPUT,
  expectedAccountId = process.env.PROMOTION_STRIPE_SANDBOX_EXPECTED_ACCOUNT,
  expectedApiVersion = STRIPE_SANDBOX_API_VERSION,
  repoRoot,
  nativeContext,
  stripe,
} = {}) {
  requireOptIn();
  requireMatch({ value: expectedAccountId, pattern: /^acct_[A-Za-z0-9]+$/, code: "expected_account_required" });
  if (expectedApiVersion !== STRIPE_SANDBOX_API_VERSION) {
    fail({ code: "api_version_mismatch" });
  }
  if (!path) {
    fail({ code: "browser_input_path_required" });
  }
  let value;
  try {
    value = JSON.parse(await readFile(path, "utf8"));
  } catch {
    fail({ code: "browser_input_unreadable" });
  }
  const input = parseBrowserInput({ value });
  if (input.accountId !== expectedAccountId) {
    fail({ code: "account_id_mismatch" });
  }
  await verifyCatalogSale({ input, repoRoot });
  if (nativeContext) {
    verifyNativeContext({ input, nativeContext });
  }
  const client = stripe ?? createStripeSandboxClient({ expectedAccountId, apiVersion: input.apiVersion });
  await verifyProviderBinding({ input, stripe: client, expectedAccountId });
  return input;
}

async function verifyCatalogSale({ input, repoRoot }) {
  const application = resolveApplicationContext({ root: repoRoot });
  let catalog;
  let product;
  let bindings;
  try {
    catalog = JSON.parse(await readFile(resolve(application.catalogRoot, "manifest.json"), "utf8"));
    product = JSON.parse(await readFile(resolve(application.catalogRoot, `products/${input.product.id}/${input.product.revision}.json`), "utf8"));
    bindings = JSON.parse(await readFile(resolve(application.appRoot, "catalog-bindings/stripe.json"), "utf8"));
  } catch {
    fail({ code: "catalog_product_unreadable" });
  }
  const definitionPath = `products/${input.product.id}/${input.product.revision}.json`;
  if (!catalog.releases?.some((release) => release.definitions?.includes(definitionPath))) {
    fail({ code: "catalog_product_unpublished" });
  }
  if (!catalog.sales?.some((sale) => sameReference({ first: sale.product, second: input.product }))) {
    fail({ code: "catalog_product_not_for_sale" });
  }
  if (product.id !== input.product.id || product.revision !== input.product.revision || product.kind !== input.product.kind
    || product.price?.amountMinor !== input.product.amountMinor || product.price?.currency !== input.product.currency
    || (product.price?.interval ?? null) !== input.product.interval || product.trialDays !== undefined) {
    fail({ code: "catalog_product_mismatch" });
  }
  verifyCatalogBinding({ input, bindings });
}

function verifyCatalogBinding({ input, bindings }) {
  const matches = bindings.filter((binding) => binding.accountId === input.accountId && binding.mode === "test"
    && sameReference({ first: binding.productRef, second: input.product }));
  if (matches.length !== 1) {
    fail({ code: "native_product_binding_missing_or_ambiguous" });
  }
  const binding = matches[0];
  if (binding.provider !== "stripe" || binding.productId !== input.product.productId || binding.priceId !== input.product.priceId
    || binding.verifiedPrice?.amountMinor !== input.product.amountMinor || binding.verifiedPrice?.currency !== input.product.currency
    || (binding.verifiedPrice?.interval ?? null) !== input.product.interval) {
    fail({ code: "native_product_binding_mismatch" });
  }
}

function verifyNativeContext({ input, nativeContext }) {
  const scope = nativeContext?.scope;
  if (scope?.provider !== "stripe" || scope.accountId !== input.accountId || scope.mode !== "test") {
    fail({ code: "native_context_scope_mismatch" });
  }
  if (nativeContext.productsComplete !== true) {
    fail({ code: "native_context_products_incomplete" });
  }
  const product = nativeContext.products?.find((candidate) => sameReference({ first: candidate.productRef, second: input.product }));
  if (!product || product.productId !== input.product.productId || product.priceId !== input.product.priceId
    || product.amountMinor !== input.product.amountMinor || product.currency !== input.product.currency || product.interval !== input.product.interval) {
    fail({ code: "native_product_binding_mismatch" });
  }
}

export async function verifyProviderPrice({ stripe, expectedAccountId, priceId, expected = {} }) {
  let account;
  let balance;
  let price;
  try {
    [account, balance, price] = await Promise.all([
      stripe.accounts.retrieve(),
      stripe.balance.retrieve(),
      stripe.prices.retrieve(priceId),
    ]);
  } catch {
    fail({ code: "provider_preflight_failed" });
  }
  const productId = typeof price.product === "string" ? price.product : price.product?.id;
  let product;
  try {
    product = typeof price.product === "string" ? await stripe.products.retrieve(price.product) : price.product;
  } catch {
    fail({ code: "provider_product_read_failed" });
  }
  const interval = price.recurring?.interval ?? null;
  const intervalCount = price.recurring?.interval_count ?? null;
  validateProviderScope({ account, balance, price, expectedAccountId, priceId });
  validateProviderTerms({ expected, interval, intervalCount, price, product, productId });
  if ((expected.productId && productId !== expected.productId) || (expected.amountMinor !== undefined && price.unit_amount !== expected.amountMinor)
    || (expected.currency && price.currency !== expected.currency)) {
    fail({ code: "provider_price_mismatch" });
  }
  return { accountId: account.id, mode: "test", productId, priceId: price.id, amountMinor: price.unit_amount, currency: price.currency, interval };
}

function validateProviderTerms({ expected, interval, intervalCount, price, product, productId }) {
  if ((Object.hasOwn(expected, "interval") && interval !== expected.interval)
    || !Number.isSafeInteger(price.unit_amount) || price.unit_amount < 0
    || (interval !== null && ((interval !== "month" && interval !== "year") || intervalCount !== 1))
    || !product || product.id !== productId || product.livemode !== false || !product.active) {
    fail({ code: "provider_scope_or_price_invalid" });
  }
}

export async function verifyProviderBinding({ input, stripe, expectedAccountId }) {
  const actual = await verifyProviderPrice({ stripe, expectedAccountId, priceId: input.product.priceId, expected: {
    productId: input.product.productId,
    amountMinor: input.product.amountMinor,
    currency: input.product.currency,
    interval: input.product.interval,
  } });
  if (actual.productId !== input.product.productId || actual.amountMinor !== input.product.amountMinor
    || actual.currency !== input.product.currency) {
    fail({ code: "provider_price_mismatch" });
  }
  return actual;
}

export function createStripeSandboxClient({
  secretKey = process.env.STRIPE_SECRET_KEY,
  expectedAccountId = process.env.PROMOTION_STRIPE_SANDBOX_EXPECTED_ACCOUNT,
  apiVersion = STRIPE_SANDBOX_API_VERSION,
} = {}) {
  requireOptIn();
  requireMatch({ value: expectedAccountId, pattern: /^acct_[A-Za-z0-9]+$/, code: "expected_account_required" });
  if (typeof secretKey !== "string" || !secretKey.startsWith("sk_test_")) {
    fail({ code: "stripe_test_secret_required" });
  }
  if (apiVersion !== STRIPE_SANDBOX_API_VERSION) {
    fail({ code: "api_version_mismatch" });
  }
  return new Stripe(secretKey, { apiVersion });
}

export async function writeBrowserReceipt({ path = process.env.PROMOTION_STRIPE_SANDBOX_BROWSER_RECEIPT, value }) {
  requireOptIn();
  const receipt = parseBrowserReceipt({ value });
  if (!path) {
    fail({ code: "browser_receipt_path_required" });
  }
  return writePrivateJson({ path, value: receipt });
}

export async function readBrowserReceipt({ path = process.env.PROMOTION_STRIPE_SANDBOX_BROWSER_RECEIPT, expectedAccountId = process.env.PROMOTION_STRIPE_SANDBOX_EXPECTED_ACCOUNT } = {}) {
  requireOptIn();
  requireMatch({ value: expectedAccountId, pattern: /^acct_[A-Za-z0-9]+$/, code: "expected_account_required" });
  const receipt = await readJson({ path, code: "browser_receipt_unreadable" });
  const parsed = parseBrowserReceipt({ value: receipt });
  if (parsed.accountId !== expectedAccountId) {
    fail({ code: "account_id_mismatch" });
  }
  return parsed;
}

function parseBrowserReceipt({ value }) {
  const receipt = objectWithKeys({ value, keys: RECEIPT_KEYS, code: "browser_receipt_shape_invalid" });
  parseBrowserInput({ value: Object.fromEntries(INPUT_KEYS.map((key) => [key, receipt[key]])) });
  if (receipt.schemaVersion !== 1) {
    fail({ code: "browser_receipt_version_invalid" });
  }
  objectWithKeys({ value: receipt.campaign, keys: ["campaignId", "revision", "ruleKey"], code: "campaign_receipt_invalid" });
  requireMatch({ value: receipt.campaign.campaignId, pattern: /^[A-Za-z0-9_-]{1,128}$/, code: "campaign_id_invalid" });
  requireInteger({ value: receipt.campaign.revision, minimum: 1, code: "campaign_revision_invalid" });
  requireMatch({ value: receipt.campaign.ruleKey, pattern: /^[A-Za-z0-9_-]{1,128}$/, code: "campaign_rule_invalid" });
  if (!Array.isArray(receipt.resources) || receipt.resources.length < 2 || receipt.resources.length > 20) {
    fail({ code: "resource_receipts_invalid" });
  }
  for (const resource of receipt.resources) {
    objectWithKeys({ value: resource, keys: RESOURCE_KEYS, code: "resource_receipt_invalid" });
    requireMatch({ value: resource.kind, pattern: /^(coupon|promotion_code)$/, code: "resource_kind_invalid" });
    requireMatch({ value: resource.operationId, pattern: /^[A-Za-z0-9_-]{1,128}$/, code: "resource_operation_id_invalid" });
    requireText({ value: resource.requestKey, maxLength: 128, code: "resource_request_key_invalid" });
    requireText({ value: resource.providerIdempotencyKey, maxLength: 255, code: "resource_provider_key_invalid" });
    requireMatch({ value: resource.providerObjectId, pattern: /^[A-Za-z0-9_-]{1,128}$/, code: "resource_provider_id_invalid" });
    if (resource.parentOperationId !== null) {
      requireMatch({ value: resource.parentOperationId, pattern: /^[A-Za-z0-9_-]{1,128}$/, code: "resource_parent_id_invalid" });
    }
  }
  const coupon = receipt.resources.find((resource) => resource.kind === "coupon");
  const promotionCode = receipt.resources.find((resource) => resource.kind === "promotion_code");
  if (!coupon || !promotionCode || promotionCode.parentOperationId !== coupon.operationId) {
    fail({ code: "resource_parent_child_mismatch" });
  }
  objectWithKeys({ value: receipt.purchase, keys: ["purchaseId", "requestKey", "checkoutSessionId", "providerIdempotencyKey", "discount"], code: "purchase_receipt_invalid" });
  requireMatch({ value: receipt.purchase.purchaseId, pattern: /^[A-Za-z0-9_-]{1,128}$/, code: "purchase_id_invalid" });
  requireText({ value: receipt.purchase.requestKey, maxLength: 128, code: "purchase_request_key_invalid" });
  requireMatch({ value: receipt.purchase.checkoutSessionId, pattern: /^cs_test_[A-Za-z0-9]+$/, code: "checkout_session_id_invalid" });
  if (receipt.purchase.providerIdempotencyKey !== null) {
    requireText({ value: receipt.purchase.providerIdempotencyKey, maxLength: 255, code: "purchase_provider_key_invalid" });
  }
  objectWithKeys({ value: receipt.purchase.discount, keys: ["resourceOperationId", "couponId", "promotionCodeId"], code: "purchase_discount_invalid" });
  if (receipt.purchase.discount.resourceOperationId !== promotionCode.operationId
    || receipt.purchase.discount.couponId !== coupon.providerObjectId
    || receipt.purchase.discount.promotionCodeId !== promotionCode.providerObjectId) {
    fail({ code: "purchase_discount_resource_mismatch" });
  }
  if (receipt.stage !== "checkout_created" || receipt.paymentEvidence !== "not_collected") {
    fail({ code: "browser_evidence_stage_invalid" });
  }
  return receipt;
}

export async function readEventEvidence({ path = process.env.PROMOTION_STRIPE_SANDBOX_EVENT_EVIDENCE, expectedAccountId = process.env.PROMOTION_STRIPE_SANDBOX_EXPECTED_ACCOUNT } = {}) {
  requireOptIn();
  requireMatch({ value: expectedAccountId, pattern: /^acct_[A-Za-z0-9]+$/, code: "expected_account_required" });
  const value = await readJson({ path, code: "event_evidence_unreadable" });
  const evidence = parseEventEvidence({ value });
  if (evidence.accountId !== expectedAccountId) {
    fail({ code: "account_id_mismatch" });
  }
  return evidence;
}

export function parseEventEvidence({ value }) {
  const evidence = objectWithKeys({ value, keys: EVENT_EVIDENCE_KEYS, code: "event_evidence_shape_invalid" });
  if (evidence.schemaVersion !== 1) {
    fail({ code: "event_evidence_version_invalid" });
  }
  requireMatch({ value: evidence.runId, pattern: /^[a-z0-9][a-z0-9-]{0,63}$/, code: "run_id_invalid" });
  requireMatch({ value: evidence.accountId, pattern: /^acct_[A-Za-z0-9]+$/, code: "account_id_invalid" });
  requireMatch({ value: evidence.mode, pattern: /^test$/, code: "provider_mode_not_test" });
  if (evidence.apiVersion !== STRIPE_SANDBOX_API_VERSION) {
    fail({ code: "api_version_mismatch" });
  }
  const product = objectWithKeys({ value: evidence.product, keys: PRODUCT_KEYS, code: "browser_input_product_invalid" });
  validateProduct({ product });
  if (evidence.purchaseId !== null) {
    requireMatch({ value: evidence.purchaseId, pattern: /^[A-Za-z0-9_-]{1,128}$/, code: "purchase_id_invalid" });
  }
  if (evidence.checkoutSessionId !== null) {
    requireMatch({ value: evidence.checkoutSessionId, pattern: /^cs_test_[A-Za-z0-9]+$/, code: "checkout_session_id_invalid" });
  }
  if (evidence.paymentEvidence !== "paid" && evidence.paymentEvidence !== "provider_only") {
    fail({ code: "payment_evidence_invalid" });
  }
  if ((evidence.purchaseId === null) !== (evidence.paymentEvidence === "provider_only")) {
    fail({ code: "payment_evidence_scope_mismatch" });
  }
  const delivery = parseEventDelivery({ evidence });
  const localEvidence = parseLocalEvidence({ value: evidence.localEvidence, originalEventIds: evidence.originalEventIds });
  if (evidence.paymentObservation !== null) {
    validatePaymentObservation({ evidence, product, localEvidence, delivery });
  }
  if (evidence.paymentEvidence === "paid" && (localEvidence.paymentFactEventIds.length === 0 || !localEvidence.sourceIds.length
    || !localEvidence.fulfillmentIds.length || !localEvidence.grantIds.length || evidence.paymentObservation === null)) {
    fail({ code: "paid_evidence_incomplete" });
  }
  if (evidence.subscription !== null) {
    validateSubscriptionEvidence({ evidence });
  }
  if (evidence.paymentEvidence === "provider_only" && evidence.subscription === null) {
    fail({ code: "provider_only_evidence_without_subscription" });
  }
  return evidence;
}

function parseEventDelivery({ evidence }) {
  if (!Array.isArray(evidence.originalEventIds) || evidence.originalEventIds.length < 1 || evidence.originalEventIds.length > 200) {
    fail({ code: "original_events_invalid" });
  }
  if (new Set(evidence.originalEventIds).size !== evidence.originalEventIds.length) {
    fail({ code: "original_events_invalid" });
  }
  for (const eventId of evidence.originalEventIds) {
    requireMatch({ value: eventId, pattern: /^evt_[A-Za-z0-9]+$/, code: "event_id_invalid" });
  }
  const delivery = objectWithKeys({ value: evidence.delivery, keys: DELIVERY_KEYS, code: "listener_delivery_invalid" });
  requireMatch({ value: delivery.eventId, pattern: /^evt_[A-Za-z0-9]+$/, code: "event_id_invalid" });
  if (typeof delivery.received !== "boolean" || !Array.isArray(delivery.forwardStatuses) || delivery.forwardStatuses.length > 20
    || delivery.forwardStatuses.some((status) => !Number.isSafeInteger(status) || status < 100 || status > 599)
    || !evidence.originalEventIds.includes(delivery.eventId)) {
    fail({ code: "listener_delivery_invalid" });
  }
  return delivery;
}

export async function writeEventEvidence({ path = process.env.PROMOTION_STRIPE_SANDBOX_EVENT_EVIDENCE, value }) {
  requireOptIn();
  const evidence = parseEventEvidence({ value });
  if (!path) {
    fail({ code: "event_evidence_path_required" });
  }
  return writePrivateJson({ path, value: evidence });
}

function validateProviderScope({ account, balance, price, expectedAccountId, priceId }) {
  if (account.id !== expectedAccountId || balance.livemode !== false || price.id !== priceId || price.livemode !== false || !price.active) {
    fail({ code: "provider_scope_or_price_invalid" });
  }
}

function parseLocalEvidence({ value, originalEventIds }) {
  const localEvidence = objectWithKeys({ value, keys: LOCAL_EVIDENCE_KEYS, code: "local_evidence_invalid" });
  for (const key of LOCAL_EVIDENCE_KEYS) {
    if (!Array.isArray(localEvidence[key]) || localEvidence[key].length > 200) {
      fail({ code: "local_evidence_invalid" });
    }
    for (const item of localEvidence[key]) {
      requireText({ value: item, maxLength: 255, code: "local_evidence_id_invalid" });
    }
  }
  if (localEvidence.paymentFactEventIds.some((id) => !originalEventIds.includes(id))) {
    fail({ code: "payment_fact_event_mismatch" });
  }
  return localEvidence;
}

function validatePaymentObservation({ evidence, product, localEvidence, delivery }) {
  const observation = objectWithKeys({ value: evidence.paymentObservation, keys: PAYMENT_OBSERVATION_KEYS, code: "payment_observation_invalid" });
  requireMatch({ value: observation.eventId, pattern: /^evt_[A-Za-z0-9]+$/, code: "event_id_invalid" });
  requireText({ value: observation.paymentId, maxLength: 255, code: "payment_id_invalid" });
  if (observation.paymentIntentId !== null) {
    requireMatch({ value: observation.paymentIntentId, pattern: /^pi_[A-Za-z0-9]+$/, code: "payment_intent_id_invalid" });
  }
  if (observation.invoiceId !== null) {
    requireMatch({ value: observation.invoiceId, pattern: /^in_[A-Za-z0-9]+$/, code: "invoice_id_invalid" });
  }
  if (observation.subscriptionId !== null) {
    requireMatch({ value: observation.subscriptionId, pattern: /^sub_[A-Za-z0-9]+$/, code: "subscription_id_invalid" });
  }
  if ((product.kind === "one_time" && (observation.invoiceId !== null || observation.subscriptionId !== null))
    || (product.kind === "subscription" && (!observation.invoiceId || !observation.subscriptionId))) {
    fail({ code: "payment_observation_product_mismatch" });
  }
  requireText({ value: observation.providerPaymentStatus, maxLength: 64, code: "payment_status_invalid" });
  validatePaymentAmounts({ observation });
  validateQuoteComparison({ observation });
  if (!evidence.originalEventIds.includes(observation.eventId)
    || !localEvidence.paymentFactEventIds.includes(observation.eventId) || delivery.eventId !== observation.eventId) {
    fail({ code: "payment_fact_event_mismatch" });
  }
}

function validatePaymentAmounts({ observation }) {
  for (const key of ["providerActual", "nativeActual"]) {
    const actual = objectWithKeys({ value: observation[key], keys: PAYMENT_AMOUNT_KEYS, code: "payment_amounts_invalid" });
    if (actual.currency !== null) {
      requireMatch({ value: actual.currency, pattern: /^[A-Za-z]{3}$/, code: "payment_currency_invalid" });
    }
    for (const amountKey of PAYMENT_AMOUNT_KEYS.slice(1)) {
      if (actual[amountKey] !== null) {
        requireInteger({ value: actual[amountKey], minimum: 0, code: "payment_amount_invalid" });
      }
    }
  }
}

function validateQuoteComparison({ observation }) {
  const comparison = objectWithKeys({ value: observation.quoteComparison,
    keys: ["expectedDiscountMinor", "actualDiscountMinor", "deltaMinor", "matches"], code: "quote_comparison_invalid" });
  requireInteger({ value: comparison.expectedDiscountMinor, minimum: 0, code: "quote_comparison_invalid" });
  if (comparison.actualDiscountMinor !== null) {
    requireInteger({ value: comparison.actualDiscountMinor, minimum: 0, code: "quote_comparison_invalid" });
  }
  const expectedDelta = comparison.actualDiscountMinor === null ? null : comparison.actualDiscountMinor - comparison.expectedDiscountMinor;
  if ((comparison.deltaMinor !== null && !Number.isSafeInteger(comparison.deltaMinor))
    || comparison.deltaMinor !== expectedDelta || comparison.matches !== (comparison.actualDiscountMinor === comparison.expectedDiscountMinor)) {
    fail({ code: "quote_comparison_invalid" });
  }
}

function validateSubscriptionEvidence({ evidence }) {
  objectWithKeys({ value: evidence.subscription, keys: ["testClockId", "customerId", "subscriptionId", "firstInvoiceId", "renewalInvoiceId", "product"], code: "subscription_evidence_invalid" });
  requireMatch({ value: evidence.subscription.testClockId, pattern: /^clock_[A-Za-z0-9]+$/, code: "test_clock_id_invalid" });
  requireMatch({ value: evidence.subscription.customerId, pattern: /^cus_[A-Za-z0-9]+$/, code: "customer_id_invalid" });
  requireMatch({ value: evidence.subscription.subscriptionId, pattern: /^sub_[A-Za-z0-9]+$/, code: "subscription_id_invalid" });
  requireMatch({ value: evidence.subscription.firstInvoiceId, pattern: /^in_[A-Za-z0-9]+$/, code: "first_invoice_id_invalid" });
  requireMatch({ value: evidence.subscription.renewalInvoiceId, pattern: /^in_[A-Za-z0-9]+$/, code: "renewal_invoice_id_invalid" });
  const product = objectWithKeys({ value: evidence.subscription.product, keys: PRODUCT_KEYS, code: "subscription_product_invalid" });
  validateProduct({ product });
  if (product.kind !== "subscription" || product.interval === null) {
    fail({ code: "subscription_product_invalid" });
  }
  if (evidence.subscription.firstInvoiceId === evidence.subscription.renewalInvoiceId) {
    fail({ code: "subscription_invoice_identity_mismatch" });
  }
}

async function writePrivateJson({ path, value }) {
  const outputPath = resolve(path);
  const temporaryPath = `${outputPath}.${process.pid}.tmp`;
  try {
    await mkdir(dirname(outputPath), { recursive: true, mode: 0o700 });
    await writeFile(temporaryPath, `${JSON.stringify(value, null, 2)}\n`, { encoding: "utf8", mode: 0o600, flag: "wx" });
    await rename(temporaryPath, outputPath);
  } catch {
    fail({ code: "evidence_write_failed" });
  }
  return { path: outputPath };
}

async function readJson({ path, code }) {
  if (!path) {
    fail({ code });
  }
  try {
    return JSON.parse(await readFile(path, "utf8"));
  } catch {
    fail({ code });
  }
}

function validateProduct({ product }) {
  requireMatch({ value: product.id, pattern: /^[a-z0-9]+(?:-[a-z0-9]+)*$/, code: "catalog_product_id_invalid" });
  requireInteger({ value: product.revision, minimum: 1, code: "catalog_product_revision_invalid" });
  requireMatch({ value: product.productId, pattern: /^prod_[A-Za-z0-9]+$/, code: "stripe_product_id_invalid" });
  requireMatch({ value: product.priceId, pattern: /^price_[A-Za-z0-9]+$/, code: "stripe_price_id_invalid" });
  requireInteger({ value: product.amountMinor, minimum: 0, code: "catalog_price_amount_invalid" });
  requireMatch({ value: product.currency, pattern: /^[a-z]{3}$/, code: "catalog_currency_invalid" });
  if (product.kind !== "one_time" && product.kind !== "subscription") {
    fail({ code: "catalog_product_kind_invalid" });
  }
  if (product.interval !== null && product.interval !== "month" && product.interval !== "year") {
    fail({ code: "catalog_product_interval_invalid" });
  }
  if ((product.kind === "one_time") !== (product.interval === null)) {
    fail({ code: "catalog_product_interval_invalid" });
  }
}

function sameReference({ first, second }) {
  return first?.id === second.id && first?.revision === second.revision;
}

function objectWithKeys({ value, keys, code }) {
  if (!value || typeof value !== "object" || Array.isArray(value)
    || Object.keys(value).some((key) => !keys.includes(key)) || keys.some((key) => !(key in value))) {
    fail({ code });
  }
  return value;
}

function requireMatch({ value, pattern, code }) {
  if (typeof value !== "string" || !pattern.test(value)) {
    fail({ code });
  }
}

function requireText({ value, maxLength, code }) {
  if (typeof value !== "string" || value.trim() !== value || value.length === 0 || value.length > maxLength
    || /(?:sk|rk|pk)_(?:test|live)_[A-Za-z0-9]+|whsec_[A-Za-z0-9]+/.test(value)) {
    fail({ code });
  }
}

function requireInteger({ value, minimum, code }) {
  if (!Number.isSafeInteger(value) || value < minimum) {
    fail({ code });
  }
}

function requireOptIn() {
  if (process.env.PROMOTION_STRIPE_SANDBOX_OPT_IN !== "1") {
    fail({ code: "sandbox_opt_in_required" });
  }
}

function fail({ code }) {
  throw Object.assign(new Error(code), { code });
}
