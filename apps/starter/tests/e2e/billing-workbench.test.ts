/** @aiPurpose Define the real local-D1 exception → original recovery → persistent review → return journey. */
import { afterAll, afterEach, beforeAll, expect, test, vi } from "vitest";
import { chromium, type Browser, type BrowserContext, type Page } from "playwright";
import { assertAccessibility } from "../../../../tools/accessibility/axe.ts";
import { getCatalogRegistry } from "@xsaas/saas-server/modules/billing/catalog/index.ts";
import { selectManualGrant } from "@xsaas/saas-server/modules/billing/fulfillment/selector.ts";
import { DEFAULT_MESSAGES, createVerifiedUserInLocalD1, SEEDED_USER_PASSWORD } from "./auth-helpers";
import { getE2ERuntimeEnv, scaleE2ETimeout } from "./e2e-environment.mjs";
import { queryLocalD1, sqlStringLiteral } from "./local-wrangler-state";
import { clickHydratedLocator, fillHydratedField as fill } from "./app-frame";

const { E2E_BASE_URL: baseUrl } = getE2ERuntimeEnv();
const timeout = scaleE2ETimeout(12_000);
const copy = DEFAULT_MESSAGES.Client.Admin.Billing.WorkbenchConsole;
const commerceCopy = DEFAULT_MESSAGES.Client.Admin.Billing.CommerceConsole;
const auth = DEFAULT_MESSAGES.Client.Auth;
const registry = getCatalogRegistry();
const packageFixture = registry.document.packages.find(
  (entry) =>
    entry.effects.length === 1 &&
    entry.effects.every(
      (effect) =>
        effect.kind === "credit_grant" &&
        effect.schedule.kind === "payment_once" &&
        effect.expiry.kind === "never" &&
        registry.getWallet(effect.wallet).scope.kind === "workspace",
    ),
);
let browser: Browser;
let context: BrowserContext | undefined;
let adminEmail: string;
let workspaceId: string;
let actorId: string;

beforeAll(async () => {
  adminEmail = `workbench-${crypto.randomUUID()}@example.com`;
  await createVerifiedUserInLocalD1({
    email: adminEmail,
    role: "admin",
    idPrefix: "usr_workbench",
  });
  actorId = await queryLocalD1({
    sql: `select id from user where email=${sqlStringLiteral(adminEmail)}`,
  });
  browser = await chromium.launch({ headless: true });
  // A direct user insert has no workspace; the authenticated app creates its personal target.
  await signedInPage("/dashboard");
  await vi.waitFor(async () => {
    workspaceId = await queryLocalD1({
      sql: `select t.id from team t join team_membership m on m.teamId=t.id and m.userId=t.personalOwnerId where t.personalOwnerId=${sqlStringLiteral(actorId)} and m.roleId='owner' and m.isSystemRole=1 and m.isActive=1`,
    });
    if (workspaceId === "") {
      throw new Error("Personal workspace fixture has not been created");
    }
  }, { timeout });
  if (workspaceId.split("\n").length !== 1) {
    throw new Error("Expected exactly one active system-owned personal workspace fixture");
  }
  await context?.close();
  context = undefined;
});
afterEach(async () => {
  await context?.close();
  context = undefined;
});
afterAll(async () => {
  await browser?.close();
});

test.skipIf(!packageFixture)(
  "investigates original fulfillment, records a durable decision and returns to the filtered queue",
  async () => {
    const fixture = await seedFulfillment({ future: false });
    const query = new URLSearchParams({
      category: "fulfillment_blocked",
      scope: "target",
      workspaceId,
    });
    const page = await signedInPage(`/admin/billing?${query}`);
    const pageErrors: string[] = [];
    page.on("pageerror", (error) => pageErrors.push(error.message));
    await page.reload();
    await page
      .getByRole("link", { name: fixture.id, exact: true })
      .waitFor({ state: "visible", timeout });
    await page.setViewportSize({ width: 1440, height: 900 });
    const firstRecord = await page.getByRole("link", { name: fixture.id, exact: true }).boundingBox();
    if (!firstRecord) {
      throw new Error("Expected the exception record to remain visible");
    }
    expect(firstRecord.y + firstRecord.height).toBeLessThan(900);
    const investigation = await page.getByRole("row").filter({ has: page.getByRole("link", { name: fixture.id, exact: true }) }).getByRole("link", { name: copy.open, exact: true }).boundingBox();
    if (!investigation) {
      throw new Error("Expected a visible investigation action beside the exception");
    }
    expect(investigation.x + investigation.width).toBeLessThanOrEqual(1440);
    const scopeCell = page.getByRole("row").filter({ has: page.getByRole("link", { name: fixture.id, exact: true }) }).getByRole("cell").nth(1);
    expect(await scopeCell.evaluate((cell) => cell.scrollWidth <= cell.clientWidth + 1)).toBe(true);
    expect(await page.getByText(copy.description, { exact: true }).count()).toBe(0);
    const queryHelp = page.getByRole("button", { name: copy.coverageTitle, exact: true });
    await queryHelp.focus();
    await page.getByText(copy.coverage, { exact: false }).waitFor({ state: "visible", timeout });
    await queryHelp.press("Escape");
    await expect.poll(() => queryHelp.getAttribute("aria-expanded"), { timeout }).toBe("false");
    await page.getByText(copy.coverage, { exact: false }).waitFor({ state: "hidden", timeout });
    await assertAccessibility({ page, label: "billing-exception-workbench" });
    await page.screenshot({ path: "tmp/e2e/admin-density-workbench-desktop.png" });
    await page.getByRole("link", { name: fixture.id, exact: true }).click();
    await page
      .getByRole("heading", { name: copy.reviewTitle, exact: true })
      .waitFor({ state: "visible", timeout });
    const reviewUrl = page.url();
    await page.getByRole("link", { name: copy.original, exact: true }).click();
    await page
      .getByRole("heading", {
        name: commerceCopy.fulfillmentDetail,
        exact: true,
      })
      .waitFor({ state: "visible", timeout });
    expect(new URL(page.url()).pathname).toContain(
      `/fulfillments/${fixture.id}`,
    );
    await page
      .getByRole("link", { name: commerceCopy.backToResults, exact: true })
      .click();
    await page
      .getByRole("heading", { name: copy.reviewTitle, exact: true })
      .waitFor({ state: "visible", timeout });
    expect(new URL(page.url()).pathname).toBe(new URL(reviewUrl).pathname);
    const reason = `Workbench review ${crypto.randomUUID()}`;
    const result =
      "Verified original record and retained its supported recovery path";
    await fill({
      field: page.getByLabel(copy.reason, { exact: true }),
      value: reason,
    });
    await fill({
      field: page.getByLabel(copy.result, { exact: true }),
      value: result,
    });
    const identity = await page
      .getByLabel(copy.requestKey, { exact: true })
      .inputValue();
    await page
      .getByRole("button", { name: copy.recordReview, exact: true })
      .click();
    await page
      .getByRole("columnheader", { name: copy.reviewReceipt, exact: true })
      .waitFor({ state: "visible", timeout });
    const countSql = `select count(*) from billing_review where actorId=${sqlStringLiteral(actorId)} and requestKey=${sqlStringLiteral(identity)}`;
    await expect
      .poll(() => queryLocalD1({ sql: countSql }), { timeout })
      .toBe("1");
    expect(
      await queryLocalD1({
        sql: `select reason || '|' || result from billing_review where actorId=${sqlStringLiteral(actorId)} and requestKey=${sqlStringLiteral(identity)}`,
      }),
    ).toBe(`${reason}|${result}`);
    expect(
      await queryLocalD1({
        sql: `select status from billing_fulfillment where id=${sqlStringLiteral(fixture.id)}`,
      }),
    ).toBe("blocked");
    const recordedAt = await queryLocalD1({
      sql: `select createdAt from billing_review where actorId=${sqlStringLiteral(actorId)} and requestKey=${sqlStringLiteral(identity)}`,
    });
    // The original-record return link pins a history window ending before this new decision.
    const historyUrl = new URL(page.url());
    historyUrl.searchParams.set("until", new Date(Number(recordedAt) + 1).toISOString());
    await page.goto(historyUrl.toString());
    await page.reload();
    await page
      .getByRole("cell", { name: reason, exact: true })
      .waitFor({ state: "visible", timeout });
    expect(pageErrors).toEqual([]);
    await page.getByRole("cell", { name: result, exact: true }).waitFor({ state: "visible", timeout });
    const returnLink = page.getByRole("link", { name: copy.back, exact: true });
    const returnHref = await returnLink.getAttribute("href");
    if (!returnHref) {
      throw new Error("Expected the persisted review to retain its return destination");
    }
    expect(new URL(returnHref, baseUrl).searchParams.get("workspaceId")).toBe(workspaceId);
    await clickHydratedLocator(returnLink);
    await page.waitForURL((url) => url.pathname.endsWith("/admin/billing") && url.searchParams.get("workspaceId") === workspaceId, { timeout });
    await page
      .getByRole("link", { name: fixture.id, exact: true })
      .waitFor({ state: "visible", timeout });
    expect(new URL(page.url()).searchParams.get("workspaceId")).toBe(
      workspaceId,
    );
    expect(new URL(page.url()).searchParams.get("category")).toBe(
      "fulfillment_blocked",
    );
    await page.goto(
      `${baseUrl}/admin/billing/audit/reviews?${new URLSearchParams({ subjectKind: "fulfillment", subjectId: fixture.id })}`,
    );
    await page
      .getByRole("cell", { name: reason, exact: true })
      .waitFor({ state: "visible", timeout });
    expect(await queryLocalD1({ sql: countSql })).toBe("1");
  },
  scaleE2ETimeout(60_000),
);

test.skipIf(!packageFixture)(
  "keeps normal future effects outside exception queues and distinguishes invalid queries from empty results",
  async () => {
    const fixture = await seedFulfillment({ future: true });
    const page = await signedInPage(
      `/admin/billing?${new URLSearchParams({ category: "fulfillment_overdue", scope: "target", workspaceId })}`,
    );
    await page
      .getByText(copy.empty, { exact: true })
      .waitFor({ state: "visible", timeout });
    expect(
      await page.getByRole("link", { name: fixture.id, exact: true }).count(),
    ).toBe(0);
    await page.goto(`${baseUrl}/admin/billing?category=unsupported_queue`);
    await page
      .getByText(copy.loadFailure, { exact: true })
      .waitFor({ state: "visible", timeout });
    expect(await page.getByText(copy.empty, { exact: true }).count()).toBe(0);
  },
  scaleE2ETimeout(45_000),
);

test.skipIf(!packageFixture)(
  "a loaded review form cannot write after its staff account is demoted",
  async () => {
    const fixture = await seedFulfillment({ future: false });
    const page = await signedInPage(
      `/admin/billing/reviews/fulfillment/${fixture.id}`,
    );
    await fill({
      field: page.getByLabel(copy.reason, { exact: true }),
      value: "Stale staff review",
    });
    await fill({
      field: page.getByLabel(copy.result, { exact: true }),
      value: "Must be refused",
    });
    const identity = await page
      .getByLabel(copy.requestKey, { exact: true })
      .inputValue();
    try {
      await queryLocalD1({
        sql: `update user set role='user' where id=${sqlStringLiteral(actorId)}`,
      });
      await page
        .getByRole("button", { name: copy.recordReview, exact: true })
        .click();
      await page
        .getByRole("alert")
        .filter({ hasText: DEFAULT_MESSAGES.Client.Errors.notAuthorized })
        .waitFor({ state: "visible", timeout });
      expect(
        await queryLocalD1({
          sql: `select count(*) from billing_review where actorId=${sqlStringLiteral(actorId)} and requestKey=${sqlStringLiteral(identity)}`,
        }),
      ).toBe("0");
    } finally {
      await queryLocalD1({
        sql: `update user set role='admin' where id=${sqlStringLiteral(actorId)}`,
      });
    }
  },
  scaleE2ETimeout(45_000),
);

async function seedFulfillment({ future }: { future: boolean }) {
  if (!packageFixture) {
    throw new Error("fixture_package_missing");
  }
  const now = Date.now();
  const [effect] = selectManualGrant({
    registry,
    input: {
      target: { workspaceId },
      packageRef: packageFixture,
      startsAt: future ? now + 3_600_000 : now - 60_000,
      expiresAt: null,
      actorId,
      reason: "Local workbench acceptance fixture",
      requestKey: crypto.randomUUID(),
    },
  });
  const id = `bf_e2e_${crypto.randomUUID()}`;
  const row = {
    id,
    scopeKey: JSON.stringify([workspaceId, null, null]),
    workspaceId,
    effectKey: effect.key,
    sourceId: effect.sourceId,
    sourceKind: effect.sourceKind,
    effectSnapshot: JSON.stringify(effect),
    packageId: effect.packageRef.id,
    packageRevision: effect.packageRef.revision,
    effectId: effect.effect.id,
    dueAt: effect.startsAt,
    status: future ? "scheduled" : "blocked",
    code: future ? null : "rule_missing",
    createdAt: now,
    updatedAt: now,
  };
  const columns = Object.keys(row)
    .map((key) => `"${key}"`)
    .join(",");
  const values = Object.values(row)
    .map((value) =>
      value === null
        ? "NULL"
        : typeof value === "number"
          ? String(value)
          : sqlStringLiteral(value),
    )
    .join(",");
  await queryLocalD1({
    sql: `insert into billing_fulfillment (${columns}) values (${values})`,
  });
  return { id };
}

async function signedInPage(path: string): Promise<Page> {
  context = await browser.newContext();
  const page = await context.newPage();
  await page.goto(`${baseUrl}/sign-in?redirect=${encodeURIComponent(path)}`);
  await fill({
    field: page.getByPlaceholder(auth.Common.emailPlaceholder),
    value: adminEmail,
  });
  await fill({
    field: page.getByPlaceholder(auth.Common.passwordPlaceholder),
    value: SEEDED_USER_PASSWORD,
  });
  await page
    .getByRole("button", { name: auth.SignIn.signInWithPassword, exact: true })
    .click();
  await page.waitForURL(
    (url) => url.pathname === new URL(path, baseUrl).pathname,
    { timeout },
  );
  return page;
}
