/** @aiPurpose Prepare native P4 cap and expiry populations while journaling original resource ownership. */
import * as staffSdk from "../../clients/admin-sdk/src/index";
import type { CampaignTerms } from "@xsaas/saas-server/modules/promotion/contracts.ts";
import { checkoutDiscountRevisionId } from "@xsaas/saas-server/modules/promotion/discounts/checkout/policy.ts";
import { readSandboxResource, type SandboxResource } from "./promotion-sandbox-helpers";
import type { PromotionSandboxFixture } from "./promotion-sandbox-fixture";
import type { BrowserPromotionCampaign } from "./promotion-workflow-helpers";

const CAMPAIGN_WINDOW_MS = 60 * 60 * 1000;
const EXPIRY_HEADROOM_MS = 5 * 60 * 1000;
const PARENT_EXPIRY_HEADROOM_MS = 15 * 60 * 1000;
const LOCAL_CLAIM_LIMIT = 10;
const PARENT_REDEMPTION_LIMIT = 2;
const DISCOUNT_BASIS_POINTS = 1250;
const SESSION_GRACE_SECONDS = 3600;
const CAPS_RULE_KEYS = ["limit-a", "limit-b", "limit-c"];

/** @aiPurpose Create one unpublished draft, prepare every original operation, then publish revision one once. */
export async function createSandboxLimitsGroup({ staff, fixture, group, onOwned }: {
  staff: staffSdk.Client;
  fixture: PromotionSandboxFixture;
  group: "caps" | "expiry";
  onOwned: (ownership: SandboxLimitsOwnership) => Promise<void>;
}): Promise<SandboxLimitsGroup> {
  const startedAt = Date.now();
  if (fixture.mode !== "test" || fixture.product.kind !== "one_time" || fixture.product.interval !== null
    || fixture.product.amountMinor !== 500 || fixture.product.currency !== "usd") {
    throw new Error("sandbox_limits_one_time_rounding_fixture_required");
  }
  const context = (await staffSdk.adminGetPromotionResourceContext({ client: staff, throwOnError: true })).data;
  const product = context.products.find((choice) => choice.source === "binding"
    && choice.productRef.id === fixture.product.id && choice.productRef.revision === fixture.product.revision
    && choice.productId === fixture.product.productId && choice.priceId === fixture.product.priceId
    && choice.amountMinor === fixture.product.amountMinor && choice.currency === fixture.product.currency
    && choice.interval === fixture.product.interval);
  if (context.scope.provider !== "stripe" || context.scope.accountId !== fixture.accountId
    || context.scope.mode !== fixture.mode || !product) {
    throw new Error("sandbox_limits_authenticated_scope_and_product_binding_required");
  }

  const ownership: SandboxLimitsOwnership = { resources: [], operations: [] };
  const ruleKeys = group === "caps" ? CAPS_RULE_KEYS : ["expiry"];
  const expiresAt = group === "expiry" ? Math.ceil((startedAt + EXPIRY_HEADROOM_MS) / 1000) * 1000 : null;
  const terms: CampaignTerms = {
    name: `Sandbox P4 ${group} ${fixture.runId} ${crypto.randomUUID()}`,
    startsAt: startedAt,
    endsAt: startedAt + CAMPAIGN_WINDOW_MS,
    limits: { campaignClaims: LOCAL_CLAIM_LIMIT, userClaims: LOCAL_CLAIM_LIMIT,
      userPeriodClaims: LOCAL_CLAIM_LIMIT, budgetUnits: fixture.product.amountMinor * LOCAL_CLAIM_LIMIT },
    rules: ruleKeys.map((key) => ({ key, kind: "checkout_discount", combinesWithReferral: false,
      conditions: { verifiedOnly: true, personalOnly: true,
        productRefs: [{ id: fixture.product.id, revision: fixture.product.revision }] } })),
  };
  const draft = accepted((await staffSdk.adminCreatePromotionCampaign({ client: staff, body: { terms }, throwOnError: true })).data);
  const campaign = { campaignId: draft.campaignId, name: terms.name, ruleKey: ruleKeys[0] };
  ownership.campaign = campaign;
  await onOwned(ownership);
  if (draft.state !== "draft" || draft.activeRevision !== null) {
    throw new Error("sandbox_limits_unpublished_draft_required");
  }
  const coupon = await createOwnedResource({ staff, ownership, onOwned, command: {
    scope: context.scope,
    revisionId: checkoutDiscountRevisionId({ campaignId: campaign.campaignId, revision: 1, ruleKey: campaign.ruleKey }),
    requestKey: `sandbox-p4:${group}:${campaign.campaignId}:coupon`,
    terms: { kind: "coupon", discount: { kind: "percent", basisPoints: DISCOUNT_BASIS_POINTS },
      duration: { kind: "once" }, productIds: [product.productId], maxRedemptions: PARENT_REDEMPTION_LIMIT,
      redeemBy: expiresAt === null ? null : expiresAt + PARENT_EXPIRY_HEADROOM_MS },
  } });
  const codes: SandboxResource[] = [];
  for (const ruleKey of ruleKeys) {
    codes.push(await createOwnedResource({ staff, ownership, onOwned, command: {
      scope: context.scope,
      revisionId: checkoutDiscountRevisionId({ campaignId: campaign.campaignId, revision: 1, ruleKey }),
      requestKey: `sandbox-p4:${group}:${campaign.campaignId}:${ruleKey}`,
      terms: { kind: "promotion_code", couponResourceId: coupon.operationId,
        code: `P4${group.toUpperCase()}${crypto.randomUUID().replaceAll("-", "").toUpperCase()}`,
        customerId: null, expiresAt, maxRedemptions: group === "caps" ? 1 : PARENT_REDEMPTION_LIMIT,
        firstTimeTransaction: false, minimumAmountMinor: null, minimumAmountCurrency: null },
    } }));
  }
  const boundTerms: CampaignTerms = { ...terms, rules: terms.rules.map((rule, index) => ({ ...rule,
    checkoutDiscount: { resourceOperationId: codes[index].operationId, sessionGraceSeconds: SESSION_GRACE_SECONDS } })) };
  const bound = accepted((await staffSdk.adminUpdatePromotionCampaign({ client: staff, path: { campaignId: campaign.campaignId },
    body: { expectedVersion: draft.draftVersion, terms: boundTerms }, throwOnError: true })).data);
  await onOwned(ownership);
  const published = accepted((await staffSdk.adminPublishPromotionCampaign({ client: staff, path: { campaignId: campaign.campaignId },
    body: { expectedVersion: bound.draftVersion }, throwOnError: true })).data);
  await onOwned(ownership);
  if (published.campaignId !== campaign.campaignId || published.revision !== 1) {
    throw new Error("sandbox_limits_original_revision_one_required");
  }
  const active = accepted((await staffSdk.adminSetPromotionCampaignState({ client: staff, path: { campaignId: campaign.campaignId },
    body: { state: "active" }, throwOnError: true })).data);
  await onOwned(ownership);
  if (active.campaignId !== campaign.campaignId || active.state !== "active" || active.activeRevision !== 1) {
    throw new Error("sandbox_limits_original_active_campaign_required");
  }
  return { campaign, coupon, codes, expiresAt, group, ownership };
}

/** @aiPurpose Disable all known children before their original parent and end only the owned campaign. */
export async function cleanupSandboxLimitsGroup({ staff, ownership }: {
  staff: staffSdk.Client; ownership: SandboxLimitsOwnership;
}): Promise<void> {
  const errors: unknown[] = [];
  const known = new Map(ownership.resources.map((resource) => [resource.operationId, resource.kind]));
  for (const operation of ownership.operations) {
    if (operation.operationId === null) {
      errors.push(new Error(`sandbox_limits_prepare_outcome_unknown:${operation.command.requestKey}`));
    } else {
      known.set(operation.operationId, operation.command.terms.kind);
    }
  }
  for (const kind of ["promotion_code", "coupon"]) {
    for (const [operationId, resourceKind] of known) {
      if (resourceKind !== kind) {
        continue;
      }
      try {
        const disabled = accepted((await staffSdk.adminDisablePromotionResource({ client: staff,
          path: { operationId }, throwOnError: true })).data);
        if (disabled.operationId !== operationId || disabled.status !== "disabled" || disabled.desiredState !== "disabled") {
          throw new Error(`sandbox_limits_native_disable_incomplete:${operationId}`);
        }
        const index = ownership.resources.findIndex((resource) => resource.operationId === operationId);
        if (index >= 0) {
          ownership.resources[index] = { ...ownership.resources[index], providerObjectId: disabled.providerObjectId,
            status: disabled.status, desiredState: disabled.desiredState };
        }
      } catch (error) {
        errors.push(new Error(`sandbox_limits_native_cleanup_failed:${operationId}`, { cause: error }));
      }
    }
  }
  if (ownership.campaign) {
    const { campaignId } = ownership.campaign;
    try {
      const ended = accepted((await staffSdk.adminSetPromotionCampaignState({ client: staff, path: { campaignId },
        body: { state: "ended" }, throwOnError: true })).data);
      if (ended.campaignId !== campaignId || ended.state !== "ended") {
        throw new Error("sandbox_limits_native_campaign_end_incomplete");
      }
    } catch (error) {
      errors.push(new Error(`sandbox_limits_native_cleanup_failed:${campaignId}`, { cause: error }));
    }
  }
  if (errors.length > 0) {
    throw new AggregateError(errors, "sandbox_limits_native_cleanup_incomplete");
  }
}

async function createOwnedResource({ staff, command, ownership, onOwned }: {
  staff: staffSdk.Client;
  command: staffSdk.AdminPreparePromotionResourceData["body"];
  ownership: SandboxLimitsOwnership;
  onOwned: (ownership: SandboxLimitsOwnership) => Promise<void>;
}): Promise<SandboxResource> {
  const operation: SandboxLimitsOwnership["operations"][number] = { command, operationId: null };
  ownership.operations.push(operation);
  await onOwned(ownership);
  const prepared = accepted((await staffSdk.adminPreparePromotionResource({ client: staff, body: command, throwOnError: true })).data);
  operation.operationId = prepared.operationId;
  await onOwned(ownership);
  const original = await readSandboxResource({ operationId: prepared.operationId });
  ownership.resources.push(original);
  await onOwned(ownership);
  if (prepared.status !== "prepared" || original.status !== "prepared" || original.desiredState !== "enabled"
    || original.requestKey !== command.requestKey || original.revisionId !== command.revisionId
    || original.accountId !== command.scope.accountId || original.mode !== command.scope.mode
    || original.kind !== command.terms.kind || !original.providerIdempotencyKey || original.providerObjectId !== null
    || original.parentOperationId !== (command.terms.kind === "promotion_code" ? command.terms.couponResourceId : null)) {
    throw new Error(`sandbox_limits_original_preparation_required:${prepared.operationId}`);
  }
  const created = accepted((await staffSdk.adminCreatePromotionResource({ client: staff, body: command, throwOnError: true })).data);
  const index = ownership.resources.indexOf(original);
  ownership.resources[index] = { ...original, providerObjectId: created.providerObjectId,
    status: created.status, desiredState: created.desiredState };
  await onOwned(ownership);
  const resource = await readSandboxResource({ operationId: original.operationId });
  ownership.resources[index] = resource;
  await onOwned(ownership);
  if (created.operationId !== original.operationId || created.status !== "ready" || created.desiredState !== "enabled"
    || !created.providerObjectId || created.providerObjectId !== resource.providerObjectId
    || resource.status !== "ready" || resource.desiredState !== "enabled"
    || resource.requestKey !== original.requestKey || resource.revisionId !== original.revisionId
    || resource.providerIdempotencyKey !== original.providerIdempotencyKey
    || resource.accountId !== original.accountId || resource.mode !== original.mode || resource.kind !== original.kind
    || resource.parentOperationId !== original.parentOperationId
    || (command.terms.kind === "promotion_code" && resource.code !== command.terms.code)) {
    throw new Error(`sandbox_limits_original_ready_resource_required:${original.operationId}`);
  }
  return resource;
}

function accepted<Value>(result: { ok: true; value: Value } | { ok: false; error: { code: string } }): Value {
  if (!result.ok) {
    throw new Error(`sandbox_limits_native_refusal:${result.error.code}`);
  }
  return result.value;
}

export interface SandboxLimitsOwnership {
  campaign?: BrowserPromotionCampaign;
  resources: SandboxResource[];
  operations: Array<{ command: staffSdk.AdminPreparePromotionResourceData["body"]; operationId: string | null }>;
}

export interface SandboxLimitsGroup {
  campaign: BrowserPromotionCampaign;
  coupon: SandboxResource;
  codes: SandboxResource[];
  expiresAt: number | null;
  group: "caps" | "expiry";
  ownership: SandboxLimitsOwnership;
}
