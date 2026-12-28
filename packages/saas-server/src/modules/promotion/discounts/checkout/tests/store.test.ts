/** Execute the production SQL with an isolated SQLite-backed fake D1 session. */
import { DatabaseSync } from "node:sqlite";
import { getTableConfig } from "drizzle-orm/sqlite-core";
import { drizzle } from "drizzle-orm/d1";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { promotionCampaignTable, promotionCampaignRevisionTable, promotionClaimTable, promotionDiscountResourceTable, promotionCheckoutAdmissionTable } from "@xsaas/saas-server/modules/promotion/storage/promotion-schema.ts";
import { createD1CheckoutAdmissionRepo } from "@xsaas/saas-server/modules/promotion/repository/index.ts";
import { createCheckoutDiscountService } from "../service";
import { checkoutContext, checkoutOffer, NOW } from "./test-fixtures";

vi.mock("server-only", () => ({}));
let sqlite: DatabaseSync;
let beforeInsert: (() => void) | undefined;

beforeEach(() => {
  sqlite = new DatabaseSync(":memory:");
  beforeInsert = undefined;
  for (const table of [promotionCampaignTable, promotionCampaignRevisionTable, promotionClaimTable, promotionDiscountResourceTable, promotionCheckoutAdmissionTable]) {
    const config = getTableConfig(table);
    sqlite.exec(`CREATE TABLE "${config.name}" (${config.columns.map((column) => `"${column.name}" ${column.getSQLType()}${column.primary ? " PRIMARY KEY" : ""}${column.notNull ? " NOT NULL" : ""}`).join(",")})`);
    for (const index of config.indexes) {
      const columns = index.config.columns.map((column) => {
        if (!("name" in column)) {
          throw new Error("plain_index_required");
        }
        return `"${column.name}"`;
      });
      sqlite.exec(`CREATE ${index.config.unique ? "UNIQUE" : ""} INDEX "${index.config.name}" ON "${config.name}" (${columns.join(",")})`);
    }
  }
});
afterEach(() => sqlite.close());

test("production INSERT persists JSON and serializes the last mixed campaign place", async () => {
  const f = await fixture();
  const preview = await f.service.preview(f.command.context);
  expect(preview.ok).toBe(true);
  beforeInsert = insertCoreClaim;
  await expect(f.service.admit(f.command)).rejects.toMatchObject({ code: "billing_product_not_for_sale" });
  expect(sqlite.prepare("select count(*) as n from promotion_checkout_admission").get()).toEqual({ n: 0 });
  expect(sqlite.prepare("select count(*) as n from promotion_claim").get()).toEqual({ n: 1 });
});

test("same-key stored snapshot replays after pause and no-offer receipts do not consume limits", async () => {
  const f = await fixture();
  sqlite.prepare('insert into promotion_checkout_admission (admissionId,scopeKey,requestKey,requestPayload,snapshot,createdAt) values (?,?,?,?,?,?)')
    .run("no-offer", "another-scope", "other-key", "none", null, NOW);
  const result = await f.service.admit(f.command);
  expect(result.snapshot?.baseAmountMinor).toBe(18000);
  expect(result.checkoutContext?.priceId).toBe(f.command.context.priceId);
  sqlite.exec("update promotion_campaign set state='paused'");
  expect(await f.service.admit(f.command)).toEqual(result);
  await f.service.linkProvider({ admissionId: result.admissionId, providerObjectId: "cs_same" });
  expect((await f.service.admit(f.command)).providerObjectId).toBe("cs_same");
  const usage = await f.store.usage({ campaignIds: ["campaign"], actorId: "buyer" });
  expect(usage.campaign).toMatchObject({ campaignClaims: 1, userClaims: 1, userPeriodClaims: 1, budgetUnits: 0 });
});

test("campaign pause between selection and INSERT blocks admission", async () => {
  const f = await fixture();
  beforeInsert = () => sqlite.exec("update promotion_campaign set state='paused'");
  await expect(f.service.admit(f.command)).rejects.toMatchObject({ code: "billing_product_not_for_sale" });
  expect(sqlite.prepare("select count(*) as n from promotion_checkout_admission").get()).toEqual({ n: 0 });
});

test("resource disable between selection and INSERT blocks admission", async () => {
  const f = await fixture();
  beforeInsert = () => sqlite.exec("update promotion_discount_resource set desiredState='disabled'");
  await expect(f.service.admit(f.command)).rejects.toMatchObject({ code: "billing_product_not_for_sale" });
  expect(sqlite.prepare("select count(*) as n from promotion_checkout_admission").get()).toEqual({ n: 0 });
});

async function fixture() {
  const offer = checkoutOffer();
  offer.campaign.limits.campaignClaims = 1;
  sqlite.prepare('insert into promotion_campaign (campaignId,state,draft,draftVersion,activeRevision,createdAt,updatedAt) values (?,?,?,?,?,?,?)')
    .run("campaign", "active", JSON.stringify(offer.campaign), 1, 1, NOW, NOW);
  sqlite.prepare('insert into promotion_campaign_revision (revisionId,campaignId,revision,terms,publishedAt) values (?,?,?,?,?)')
    .run("revision", "campaign", 1, JSON.stringify(offer.campaign), NOW);
  const db = drizzle({ prepare } as unknown as D1DatabaseSession);
  await db.insert(promotionDiscountResourceTable).values(offer.resource);
  const store = createD1CheckoutAdmissionRepo({ db });
  return { store, service: createCheckoutDiscountService({ repo: store, loadOffers: async () => [offer], now: () => NOW }),
    command: { context: checkoutContext(), requestKey: "checkout-key", requestPayload: "fixed-parameters" } };
}

function insertCoreClaim() {
  sqlite.prepare(`insert into promotion_claim (claimId,campaignId,campaignRevision,ruleKey,actorUserId,targetUserId,workspaceId,sourceKind,sourceId,periodKey,admissionKey,requestKey,parameters,budgetUnits,createdAt)
    values (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`).run("claim", "campaign", 1, "welcome", "other-buyer", "other-buyer", "other-workspace", "verification", "verification", "registration", "welcome-claim", "welcome-key", "{}", 0, NOW);
}

function prepare(query: string) {
  let bindings: (string | number | null)[] = [];
  const statement = {
    bind(...values: (string | number | null)[]) {
      bindings = values;
      return statement;
    },
    async first() {
      return sqlite.prepare(query).get(...bindings) ?? null;
    },
    async all() {
      return { results: sqlite.prepare(query).all(...bindings) };
    },
    async raw() {
      const sql = sqlite.prepare(query);
      sql.setReturnArrays(true);
      return sql.all(...bindings);
    },
    async run() {
      if (query.startsWith('insert into "promotion_checkout_admission"')) {
        beforeInsert?.();
        beforeInsert = undefined;
      }
      const result = sqlite.prepare(query).run(...bindings);
      return { success: true, results: [], meta: { changes: Number(result.changes) } };
    },
  };
  return statement;
}
