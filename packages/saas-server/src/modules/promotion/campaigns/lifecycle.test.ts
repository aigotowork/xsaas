import { createD1DiscountResourcesRepo, createD1PromotionCampaignRepo } from "@xsaas/saas-server/modules/promotion/repository/index.ts";
/** @aiPurpose Verify native campaign transitions, immutable releases and guarded persistence using production SQL. */
import { validateCampaignCheckout } from "@xsaas/saas-server/modules/promotion/campaigns/checkout.ts";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { promotionDiscountResourceTable } from "@xsaas/saas-server/modules/promotion/storage/promotion-schema.ts";
import { createPromotionCampaignsService } from "./index";
import { checkoutDiscountRevisionId } from "../discounts/checkout/policy";
import { checkoutOffer, NOW } from "../discounts/checkout/tests/test-fixtures";
import { campaignTerms, createTestDatabase, resultValue } from "@xsaas/app/tests/fixtures/promotion-campaigns.ts";
import type { CampaignState, CampaignTerms, PromotionCampaign, PromotionFailureCode } from "../contracts";

vi.mock("server-only", () => ({}));

const OPERATIONS = ["update", "publish", "active", "paused", "ended"] as const;
const STATE_CASES: StateCase[] = [
  { state: "draft", published: false, outcomes: ["ok", "ok", "not_ready", "not_ready", "not_ready"] },
  { state: "draft", published: true, outcomes: ["ok", "ok", "ok", "ok", "ok"] },
  { state: "active", published: true, outcomes: ["ok", "ok", "ok", "ok", "ok"] },
  { state: "paused", published: true, outcomes: ["ok", "ok", "ok", "ok", "ok"] },
  { state: "ended", published: true, outcomes: ["ended", "ended", "ended", "ended", "ok"] },
];
let storage: ReturnType<typeof createTestDatabase>;
let service: ReturnType<typeof createPromotionCampaignsService>;

beforeEach(() => {
  storage = createTestDatabase();
  service = createPromotionCampaignsService({ repo: createD1PromotionCampaignRepo({ db: storage.db, now: Date.now }), now: Date.now, validateCheckout: (input) => validateCampaignCheckout({ ...input, readResource: createD1DiscountResourcesRepo({ database: storage.database.withSession("first-primary") }).get }), validatePackage: () => true });
});
afterEach(() => storage.sqlite.close());

describe("PB-CAMPAIGN-01: campaign administrative transition matrix", () => {
  it.each(STATE_CASES.flatMap((row) => OPERATIONS.map((operation, index) => ({
    ...row, operation, outcome: row.outcomes[index], label: `${row.state}/${row.published ? "published" : "unpublished"} -> ${operation}`,
  }))))("$label: $outcome", async ({ state, published, operation, outcome }) => {
    const before = await prepareCampaign({ state, published });
    const originalRevisions = revisionRows();
    const terms = { ...before.draft, name: "Edited channel package" };
    const result = operation === "update"
      ? await service.updateDraft({ campaignId: before.campaignId, expectedVersion: before.draftVersion, terms, now: 4000 })
      : operation === "publish"
        ? await service.publish({ campaignId: before.campaignId, expectedVersion: before.draftVersion, now: 4000 })
        : await service.setState({ campaignId: before.campaignId, state: operation, now: 4000 });
    const after = await service.get({ campaignId: before.campaignId });
    if (outcome !== "ok") {
      expect(result).toEqual({ ok: false, error: { code: outcome } });
      expect(after).toEqual(before);
      expect(revisionRows()).toEqual(originalRevisions);
      return;
    }
    expect(result.ok).toBe(true);
    const sameState = operation === state;
    expect(after).toEqual({
      ...before,
      draft: operation === "update" ? terms : before.draft,
      activeRevision: operation === "publish" ? (before.activeRevision ?? 0) + 1 : before.activeRevision,
      state: operation === "update" || operation === "publish" ? before.state : operation,
      draftVersion: before.draftVersion + (sameState ? 0 : 1),
      updatedAt: sameState ? before.updatedAt : 4000,
    });
    expect(revisionRows().slice(0, originalRevisions.length)).toEqual(originalRevisions);
    expect(revisionRows()).toHaveLength(originalRevisions.length + (operation === "publish" ? 1 : 0));
    if (operation === "publish") {
      expect(await service.getRevision({ campaignId: before.campaignId })).toEqual({
        ...before.draft, campaignId: before.campaignId, revision: (before.activeRevision ?? 0) + 1, publishedAt: 4000,
      });
    }
  });

  it.each(["update", "publish"] as const)("rejects a stale %s after a state transition without any write", async (operation) => {
    const initial = await prepareCampaign({ state: "active", published: true });
    const paused = resultValue(await service.setState({ campaignId: initial.campaignId, state: "paused", now: 4000 }));
    const history = revisionRows();
    const command = { campaignId: initial.campaignId, expectedVersion: initial.draftVersion, now: 5000 };
    const result = operation === "publish" ? await service.publish(command)
      : await service.updateDraft({ ...command, terms: { ...initial.draft, name: "Stale edit" } });
    expect(result).toEqual({ ok: false, error: { code: "revision_conflict" } });
    expect(await service.get({ campaignId: initial.campaignId })).toEqual(paused);
    expect(revisionRows()).toEqual(history);
  });
});

describe("PB-CAMPAIGN-01: campaign publication persistence", () => {
  it("keeps old release terms immutable while an active draft and its next publication change", async () => {
    const before = await prepareCampaign({ state: "active", published: true });
    const original = await service.getRevision({ campaignId: before.campaignId, revision: 1 });
    const changed = { ...before.draft, name: "Next release", rules: [{ ...before.draft.rules[0], reward: {
      ...before.draft.rules[0].reward!, quantity: 3,
    } }] };
    const updated = resultValue(await service.updateDraft({ campaignId: before.campaignId, expectedVersion: before.draftVersion, terms: changed, now: 4000 }));
    expect(await service.getRevision({ campaignId: before.campaignId })).toEqual(original);
    expect((await service.listPublished({ now: 5000 })).items).toEqual([original]);
    const released = resultValue(await service.publish({ campaignId: before.campaignId, expectedVersion: updated.draftVersion, now: 5000 }));
    expect(released).toEqual({ ...changed, campaignId: before.campaignId, revision: 2, publishedAt: 5000 });
    expect((await service.get({ campaignId: before.campaignId }))?.state).toBe("active");
    expect(await service.getRevision({ campaignId: before.campaignId, revision: 1 })).toEqual(original);
    expect((await service.listPublished({ now: 5000 })).items).toEqual([released]);
  });

  it("a writer winning after publication preflight leaves no orphan revision", async () => {
    const initial = await prepareCampaign({ state: "active", published: true });
    const history = revisionRows();
    storage.beforeBatchOnce(() => storage.sqlite.prepare('UPDATE promotion_campaign SET "draftVersion"="draftVersion"+1,state=? WHERE "campaignId"=?')
      .run("paused", initial.campaignId));
    expect(await service.publish({ campaignId: initial.campaignId, expectedVersion: initial.draftVersion, now: 5000 }))
      .toEqual({ ok: false, error: { code: "revision_conflict" } });
    expect(await service.get({ campaignId: initial.campaignId })).toMatchObject({ state: "paused", draftVersion: initial.draftVersion + 1, activeRevision: 1 });
    expect(revisionRows()).toEqual(history);
  });

  it("a failed release insert rolls back the publication pointer and version", async () => {
    const initial = await prepareCampaign({ state: "draft", published: false });
    storage.sqlite.exec("CREATE TRIGGER fail_release BEFORE INSERT ON promotion_campaign_revision BEGIN SELECT RAISE(ABORT, 'release_insert_failed'); END");
    await expect(service.publish({ campaignId: initial.campaignId, expectedVersion: initial.draftVersion, now: 5000 })).rejects.toThrow("release_insert_failed");
    expect(await service.get({ campaignId: initial.campaignId })).toEqual(initial);
    expect(revisionRows()).toEqual([]);
  });

  it("two same-version publications produce exactly one immutable release", async () => {
    const initial = await prepareCampaign({ state: "draft", published: false });
    const command = { campaignId: initial.campaignId, expectedVersion: initial.draftVersion, now: 5000 };
    const results = await Promise.all([service.publish(command), service.publish(command)]);
    expect(results.filter((result) => result.ok)).toHaveLength(1);
    expect(results.filter((result) => !result.ok)).toEqual([{ ok: false, error: { code: "revision_conflict" } }]);
    expect(revisionRows()).toHaveLength(1);
    expect(await service.get({ campaignId: initial.campaignId })).toMatchObject({ activeRevision: 1, draftVersion: 2, state: "draft" });
  });

  it("PB-CHECKIN-01: removing then reintroducing a key cannot change its historical check-in identity", async () => {
    const terms = campaignTerms();
    terms.rules = [{ ...terms.rules[0], key: "daily", kind: "check_in", checkIn: { kind: "calendar_day", timeZone: "UTC" } }];
    const initial = resultValue(await service.createDraft({ terms, now: 1000 }));
    resultValue(await service.publish({ campaignId: initial.campaignId, expectedVersion: 1, now: 2000 }));
    const removed = { ...campaignTerms(), name: "No daily rule" };
    resultValue(await service.updateDraft({ campaignId: initial.campaignId, expectedVersion: 2, terms: removed, now: 3000 }));
    resultValue(await service.publish({ campaignId: initial.campaignId, expectedVersion: 3, now: 4000 }));
    const history = revisionRows();
    const changed = { ...terms, rules: [{ ...terms.rules[0], checkIn: { kind: "calendar_day" as const, timeZone: "Asia/Shanghai" } }] };
    resultValue(await service.updateDraft({ campaignId: initial.campaignId, expectedVersion: 4, terms: changed, now: 5000 }));
    expect(await service.publish({ campaignId: initial.campaignId, expectedVersion: 5, now: 6000 }))
      .toEqual({ ok: false, error: { code: "invalid_input" } });
    expect(revisionRows()).toEqual(history);
    expect(await service.getRevision({ campaignId: initial.campaignId })).toMatchObject({ revision: 2, name: removed.name });
    const restored = resultValue(await service.updateDraft({ campaignId: initial.campaignId, expectedVersion: 5, terms, now: 7000 }));
    expect(resultValue(await service.publish({ campaignId: initial.campaignId, expectedVersion: restored.draftVersion, now: 8000 })).revision).toBe(3);
  });

  it("PB-DISCOUNT-01: persists an unbound checkout draft then requires a ready resource for the exact intended release", async () => {
    const offer = checkoutOffer();
    const terms: CampaignTerms = { name: "Checkout preparation", startsAt: NOW - 1000, endsAt: NOW + 10_000,
      limits: offer.campaign.limits, rules: [{ ...offer.rule, checkoutDiscount: undefined }] };
    expect(resultValue(await service.previewDraft({ terms })).terms).toEqual(terms);
    const initial = resultValue(await service.createDraft({ terms, now: NOW }));
    expect(await service.publish({ campaignId: initial.campaignId, expectedVersion: 1, now: NOW }))
      .toEqual({ ok: false, error: { code: "invalid_input" } });
    const bound = resultValue(await service.updateDraft({ campaignId: initial.campaignId, expectedVersion: 1,
      terms: { ...terms, rules: [offer.rule] }, now: NOW }));
    expect(await service.publish({ campaignId: initial.campaignId, expectedVersion: bound.draftVersion, now: NOW }))
      .toEqual({ ok: false, error: { code: "not_ready" } });
    const revisionId = checkoutDiscountRevisionId({ campaignId: initial.campaignId, revision: 1, ruleKey: offer.rule.key });
    const resource = { ...offer.resource, revisionId, status: "prepared" as const, providerSnapshot: { ...offer.resource.providerSnapshot!, revisionId } };
    await storage.db.insert(promotionDiscountResourceTable).values(resource);
    expect(await service.publish({ campaignId: initial.campaignId, expectedVersion: bound.draftVersion, now: NOW }))
      .toEqual({ ok: false, error: { code: "not_ready" } });
    storage.sqlite.exec("UPDATE promotion_discount_resource SET status='ready'");
    resultValue(await service.publish({ campaignId: initial.campaignId, expectedVersion: bound.draftVersion, now: NOW }));
    const published = await service.get({ campaignId: initial.campaignId });
    expect(published).toMatchObject({ state: "draft", activeRevision: 1 });
    storage.sqlite.exec("UPDATE promotion_discount_resource SET desiredState='disabled'");
    expect(await service.setState({ campaignId: initial.campaignId, state: "active", now: NOW }))
      .toEqual({ ok: false, error: { code: "not_ready" } });
    expect(await service.get({ campaignId: initial.campaignId })).toEqual(published);
    storage.sqlite.exec("UPDATE promotion_discount_resource SET desiredState='enabled'");
    resultValue(await service.setState({ campaignId: initial.campaignId, state: "active", now: NOW }));
    const active = (await service.get({ campaignId: initial.campaignId }))!;
    expect(await service.publish({ campaignId: initial.campaignId, expectedVersion: active.draftVersion, now: NOW }))
      .toEqual({ ok: false, error: { code: "not_ready" } });
    expect(await service.get({ campaignId: initial.campaignId })).toEqual(active);
    expect(revisionRows()).toHaveLength(1);
  });
});

describe("PB-CAMPAIGN-01: published campaign discovery", () => {
  it.each([
    { now: 999, visible: false }, { now: 1000, visible: true },
    { now: 99_999, visible: true }, { now: 100_000, visible: false },
  ])("uses inclusive start and exclusive end at $now", async ({ now, visible }) => {
    const campaign = await prepareCampaign({ state: "active", published: true });
    const page = await service.listPublished({ now });
    expect(page.items.map((item) => item.campaignId)).toEqual(visible ? [campaign.campaignId] : []);
  });

  it("paginates tied creation times, excludes paused/ended/drafts and filters on published kind", async () => {
    const active = [];
    for (let index = 0; index < 3; index++) {
      active.push(await prepareCampaign({ state: "active", published: true }));
    }
    await prepareCampaign({ state: "paused", published: true });
    await prepareCampaign({ state: "ended", published: true });
    await prepareCampaign({ state: "draft", published: true });
    await prepareCampaign({ state: "draft", published: false });
    const first = await service.listPublished({ kind: "redeem_package", now: 5000, page: { limit: 2 } });
    expect(first.nextCursor).not.toBeNull();
    const second = await service.listPublished({ kind: "redeem_package", now: 5000, page: { limit: 2, cursor: first.nextCursor! } });
    expect(second.nextCursor).toBeNull();
    expect([...first.items, ...second.items].map((item) => item.campaignId))
      .toEqual(active.map((item) => item.campaignId).sort().reverse());
    expect((await service.listPublished({ kind: "check_in", now: 5000 })).items).toEqual([]);
    const listed = [];
    let cursor: string | undefined;
    do {
      const page = await service.list({ page: { limit: 2, cursor } });
      listed.push(...page.items);
      cursor = page.nextCursor ?? undefined;
    } while (cursor);
    expect(new Set(listed.map((item) => item.campaignId)).size).toBe(7);
    expect(listed.map((item) => item.campaignId)).toEqual(listed.map((item) => item.campaignId).sort().reverse());
  });
});

async function prepareCampaign({ state, published }: { state: CampaignState; published: boolean }): Promise<PromotionCampaign> {
  const created = resultValue(await service.createDraft({ terms: campaignTerms(), now: 1000 }));
  if (published) {
    resultValue(await service.publish({ campaignId: created.campaignId, expectedVersion: 1, now: 2000 }));
  }
  if (state !== "draft") {
    resultValue(await service.setState({ campaignId: created.campaignId, state, now: 3000 }));
  }
  return (await service.get({ campaignId: created.campaignId }))!;
}

function revisionRows() {
  return storage.sqlite.prepare('SELECT * FROM promotion_campaign_revision ORDER BY revision').all();
}

interface StateCase {
  state: CampaignState;
  published: boolean;
  outcomes: [Outcome, Outcome, Outcome, Outcome, Outcome];
}
type Outcome = "ok" | PromotionFailureCode;
