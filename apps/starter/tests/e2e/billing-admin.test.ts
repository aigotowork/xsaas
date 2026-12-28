/** @aiPurpose Exercise real catalog export and local D1 staff grant/recovery/history paths. */
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { afterAll, afterEach, beforeAll, expect, test } from "vitest";
import { chromium, type Browser, type BrowserContext, type Locator, type Page } from "playwright";
import { getCatalogRegistry } from "@xsaas/saas-server/modules/billing/catalog/index.ts";
import { DEFAULT_MESSAGES, createVerifiedUserInLocalD1, SEEDED_USER_PASSWORD } from "./auth-helpers";
import { getE2ERuntimeEnv, scaleE2ETimeout } from "./e2e-environment.mjs";
import { queryLocalD1, sqlStringLiteral } from "./local-wrangler-state";

const baseUrl = getE2ERuntimeEnv().E2E_BASE_URL;
const timeout = scaleE2ETimeout(8_000);
const copy = DEFAULT_MESSAGES.Client.Admin.Billing;
const catalogCopy = copy.CatalogConsole;
const auth = DEFAULT_MESSAGES.Client.Auth;
const registry = getCatalogRegistry();
const packageFixture = registry.document.packages.find(
  (entry) =>
    entry.effects.length === 1 &&
    entry.effects.every(
      (effect) =>
        effect.kind === "credit_grant" &&
        effect.schedule.kind === "payment_once" &&
        effect.expiry.kind === "never",
    ),
);
let browser: Browser;
let context: BrowserContext | undefined;
let adminEmail: string;

beforeAll(async () => {
  adminEmail = `billing-admin-${crypto.randomUUID()}@example.com`;
  await createVerifiedUserInLocalD1({
    email: adminEmail,
    role: "admin",
    idPrefix: "usr_billing_admin",
  });
  browser = await chromium.launch({ headless: true });
});
afterEach(async () => {
  await context?.close();
  context = undefined;
});
afterAll(async () => {
  await browser?.close();
});

test("creates a typed draft, validates pinned references and downloads repository-ready JSON", async () => {
  const page = await signedInPage("/admin/billing/catalog/editor");
  const id = `admin-feature-${crypto.randomUUID()}`;
  await fill({
    field: page.getByLabel(catalogCopy.id, { exact: true }),
    value: id,
  });
  await fill({
    field: page.getByLabel(catalogCopy.name, { exact: true }),
    value: "Export acceptance feature",
  });
  await page
    .getByRole("button", { name: catalogCopy.createDraft, exact: true })
    .click();
  await expect
    .poll(
      async () =>
        page.getByLabel(catalogCopy.json, { exact: true }).inputValue(),
      { timeout },
    )
    .toContain(id);
  await page
    .getByRole("button", { name: catalogCopy.validateExport, exact: true })
    .click();
  const downloadButton = page
    .getByRole("button", { name: catalogCopy.download, exact: true })
    .first();
  await downloadButton.waitFor({ state: "visible", timeout });
  const downloadEvent = page.waitForEvent("download");
  await downloadButton.click();
  const download = await downloadEvent;
  const path = await download.path();
  expect(path).toBeTruthy();
  const json: unknown = JSON.parse(await readFile(path, "utf8"));
  expect(json).toMatchObject({
    schemaVersion: 1,
    entitlements: [{ id, revision: 1, kind: "feature" }],
  });
  await page
    .getByText(`src/catalog/entitlements/${id}/1.json`, { exact: true })
    .waitFor({ state: "visible", timeout });
  await fill({
    field: page.getByLabel(catalogCopy.json, { exact: true }),
    value: "{invalid-json",
  });
  await expect
    .poll(() =>
      page
        .getByRole("button", { name: catalogCopy.download, exact: true })
        .count(),
    )
    .toBe(0);
});

test.skipIf(registry.document.products.length === 0)(
  "searches a fixed product, follows relationships, returns with filters and clones a validated revision",
  async () => {
    const product = registry.document.products[0];
    if (!product) {
      throw new Error("Expected a published catalog product");
    }
    const page = await signedInPage("/admin/billing/catalog");
    const searchForm = page.locator("form").filter({
      has: page.getByLabel(catalogCopy.search, { exact: true }),
    });
    await fill({
      field: searchForm.getByLabel(catalogCopy.search, { exact: true }),
      value: product.id,
    });
    await searchForm
      .getByRole("button", { name: catalogCopy.searchAction, exact: true })
      .click();
    await page.waitForURL(
      (url) => url.searchParams.get("search") === product.id,
      { timeout },
    );
    const productLink = page
      .getByRole("link", { name: product.name, exact: true })
      .and(
        page.locator(
          `a[href*="/catalog/products/${encodeURIComponent(product.id)}/${product.revision}"]`,
        ),
      );
    const selectedReturn = new URL(page.url());
    selectedReturn.searchParams.set("selected", `products/${product.id}@${product.revision}`);
    const returnTo = selectedReturn.pathname + selectedReturn.search;
    await expect.poll(() => catalogReturnTo(productLink.first()), { timeout }).toBe(returnTo);
    await productLink.first().click();
    await page
      .getByText(catalogCopy.purchaseTerms, { exact: true })
      .waitFor({ state: "visible", timeout });
    await page
      .getByText(catalogCopy.relationshipTable, { exact: true })
      .waitFor({ state: "visible", timeout });
    const packageRef = product.packages[0];
    if (packageRef) {
      const packageLink = page
        .getByRole("link", {
          name: `${packageRef.id}@${packageRef.revision}`,
          exact: true,
        })
        .first();
      await expect.poll(() => catalogReturnTo(packageLink), { timeout }).toBe(returnTo);
      await packageLink.click();
      await page
        .getByText(catalogCopy.effects, { exact: true })
        .waitFor({ state: "visible", timeout });
      const map = page.getByRole("list", {
        name: catalogCopy.relationshipMap,
        exact: true,
      });
      const productRelationship = map
        .getByRole("link", {
          name: `${catalogCopy.products} · ${product.id}@${product.revision}`,
          exact: true,
        });
      await productRelationship.waitFor({ state: "visible", timeout });
      await expect.poll(() => catalogReturnTo(productRelationship), { timeout }).toBe(returnTo);
    }
    await expect.poll(() => page.getByRole("link", { name: catalogCopy.backToResults, exact: true }).getAttribute("href"), { timeout }).toBe(returnTo);
    await page
      .getByRole("link", { name: catalogCopy.backToResults, exact: true })
      .click();
    await expect
      .poll(
        () => searchForm.getByLabel(catalogCopy.search, { exact: true }).inputValue(),
        { timeout },
      )
      .toBe(product.id);
    await expect
      .poll(() => new URL(page.url()).searchParams.get("selected"), { timeout })
      .toBe(`products/${product.id}@${product.revision}`);
    await page.setViewportSize({ width: 390, height: 844 });
    await expect.poll(() => catalogReturnTo(page.getByRole("link", { name: catalogCopy.bindings, exact: true })), { timeout }).toBe(returnTo);
    await page
      .getByRole("link", { name: catalogCopy.bindings, exact: true })
      .click();
    await page
      .getByText(catalogCopy.readinessHelp, { exact: true })
      .waitFor({ state: "visible", timeout });
    await expect.poll(() => page.getByRole("link", { name: catalogCopy.backToResults, exact: true }).getAttribute("href"), { timeout }).toBe(returnTo);
    await page
      .getByRole("link", { name: catalogCopy.backToResults, exact: true })
      .click();
    await expect
      .poll(() => new URL(page.url()).searchParams.get("search"), { timeout })
      .toBe(product.id);
    await expect.poll(() => catalogReturnTo(productLink.first()), { timeout }).toBe(returnTo);
    await productLink.first().click();
    await page
      .getByRole("link", { name: catalogCopy.prepareRevision, exact: true })
      .click();
    await page
      .getByRole("button", { name: catalogCopy.clone, exact: true })
      .click();
    const jsonField = page.getByLabel(catalogCopy.json, { exact: true });
    await expect
      .poll(
        async () => {
          const value = await jsonField.inputValue();
          return value ? JSON.parse(value) : null;
        },
        { timeout },
      )
      .toMatchObject({
        products: [{ id: product.id, revision: expect.any(Number) }],
      });
    const draft = JSON.parse(await jsonField.inputValue());
    expect(draft.products[0].revision).toBeGreaterThan(product.revision);
    await page
      .getByRole("button", { name: catalogCopy.validateExport, exact: true })
      .click();
    await page
      .getByText(catalogCopy.valid, { exact: true })
      .waitFor({ state: "visible", timeout });
    const downloadEvent = page.waitForEvent("download");
    await page
      .getByRole("button", { name: catalogCopy.download, exact: true })
      .first()
      .click();
    const download = await downloadEvent;
    const downloadedPath = await download.path();
    expect(downloadedPath).toBeTruthy();
    const exported = JSON.parse(await readFile(downloadedPath, "utf8"));
    expect(exported.products[0].packages).toEqual(product.packages);
    await fill({ field: jsonField, value: "{invalid-json" });
    await expect
      .poll(
        () =>
          page
            .getByRole("button", { name: catalogCopy.download, exact: true })
            .count(),
        { timeout },
      )
      .toBe(0);
    await page
      .getByRole("button", { name: catalogCopy.validateExport, exact: true })
      .click();
    await page
      .getByText(catalogCopy.invalidDraft, { exact: true })
      .waitFor({ state: "visible", timeout });
    await page
      .getByRole("link", { name: catalogCopy.backToResults, exact: true })
      .click();
    await page
      .getByRole("link", { name: catalogCopy.draftEditor, exact: true })
      .click();
    await expect
      .poll(() => jsonField.inputValue(), { timeout })
      .toBe("{invalid-json");
  },
);

test.skipIf(!packageFixture)(
  "previews, grants once, inspects and retries original fulfillment, adjusts and revokes",
  async () => {
    if (!packageFixture) {
      throw new Error("Expected an explicit one-time credit package");
    }
    const page = await signedInPage("/admin/billing/workspaces");
    const workspaceId = await queryLocalD1({
      sql: `select m.teamId from team_membership m join user u on u.id=m.userId where u.email=${sqlStringLiteral(adminEmail)} limit 1`,
    });
    expect(workspaceId).not.toBe("");
    await page.goto(
      `${baseUrl}/admin/billing/workspaces/${encodeURIComponent(workspaceId)}`,
    );
    await expandPanel(page.getByRole("button").filter({ hasText: copy.AssetsConsole.manualActions }));
    const grant = page.getByRole("form", { name: copy.grant, exact: true });
    await hydrated(grant.getByRole("combobox", { name: copy.package, exact: true }));
    await grant.getByRole("combobox", { name: copy.package, exact: true }).fill(`${packageFixture.id}@${packageFixture.revision}`);
    await page.locator(".ant-select-dropdown")
      .getByTitle(`${packageFixture.name} · ${packageFixture.id}@${packageFixture.revision}`, { exact: true }).click();
    const requestKey = `admin-e2e-${crypto.randomUUID()}`;
    await fill({
      field: grant.getByLabel(copy.reason, { exact: true }),
      value: "Local grant acceptance",
    });
    await fill({
      field: grant.getByLabel(copy.requestKey, { exact: true }),
      value: requestKey,
    });
    await previewGrant(grant);
    const execute = page.getByRole("button", {
      name: copy.executeGrant,
      exact: true,
    });
    await execute.waitFor({ state: "visible", timeout });
    await fill({ field: grant.getByLabel(copy.reason, { exact: true }), value: "Revised local grant acceptance" });
    await expect.poll(() => execute.count(), { timeout }).toBe(0);
    await previewGrant(grant);
    await execute.waitFor({ state: "visible", timeout });
    const alternativePackage = registry.document.packages.find((entry) =>
      entry.id !== packageFixture.id || entry.revision !== packageFixture.revision,
    );
    if (alternativePackage) {
      await grant.getByRole("combobox", { name: copy.package, exact: true }).fill(`${alternativePackage.id}@${alternativePackage.revision}`);
      await page.locator(".ant-select-dropdown")
        .getByTitle(`${alternativePackage.name} · ${alternativePackage.id}@${alternativePackage.revision}`, { exact: true }).click();
      await expect.poll(() => execute.count(), { timeout }).toBe(0);
      await grant.getByRole("combobox", { name: copy.package, exact: true }).fill(`${packageFixture.id}@${packageFixture.revision}`);
      await page.locator(".ant-select-dropdown")
        .getByTitle(`${packageFixture.name} · ${packageFixture.id}@${packageFixture.revision}`, { exact: true }).click();
      await previewGrant(grant);
      await execute.waitFor({ state: "visible", timeout });
    }
    expect(
      await queryLocalD1({
        sql: `select count(*) from billing_commerce_request where workspaceId=${sqlStringLiteral(workspaceId)} and requestKey=${sqlStringLiteral(requestKey)}`,
      }),
    ).toBe("0");
    await execute.click();
    const resultLink = page.getByRole("status").getByRole("link").first();
    await resultLink.waitFor({ state: "visible", timeout });
    const resultHref = await resultLink.getAttribute("href");
    expect(resultHref).toContain("/fulfillments/");
    const fulfillmentId = decodeURIComponent(
      new URL(resultHref!, baseUrl).pathname.split("/").at(-1)!,
    );
    const grantCountSql = `select count(*) from billing_grant where sourceKey=(select effectKey from billing_fulfillment where id=${sqlStringLiteral(fulfillmentId)})`;
    expect(await queryLocalD1({ sql: grantCountSql })).toBe("1");
    await execute.click();
    await expect.poll(() => execute.isEnabled(), { timeout }).toBe(true);
    expect(await queryLocalD1({ sql: grantCountSql })).toBe("1");

    // Model a recoverable stale fulfillment projection after the durable grant succeeded.
    await queryLocalD1({
      sql: `update billing_fulfillment set status='blocked', code='local_recovery_fixture' where id=${sqlStringLiteral(fulfillmentId)}`,
    });
    await page.goto(new URL(resultHref!, baseUrl).toString());
    const retry = page.getByRole("form", { name: copy.retry, exact: true });
    await fill({
      field: retry.getByLabel(copy.CommerceConsole.reason, { exact: true }),
      value: "Reconcile durable grant",
    });
    await retry.getByRole("button", { name: copy.retry, exact: true }).click();
    await expect
      .poll(
        () =>
          queryLocalD1({
            sql: `select status from billing_fulfillment where id=${sqlStringLiteral(fulfillmentId)}`,
          }),
        { timeout },
      )
      .toBe("succeeded");
    expect(await queryLocalD1({ sql: grantCountSql })).toBe("1");

    await page.goto(
      `${baseUrl}/admin/billing/workspaces/${encodeURIComponent(workspaceId)}?view=balances`,
    );
    await expandPanel(page.getByRole("button").filter({ hasText: copy.AssetsConsole.manualActions }));
    const adjustment = page.getByRole("form", {
      name: copy.adjust,
      exact: true,
    });
    await fill({
      field: adjustment.getByLabel(copy.reason, { exact: true }),
      value: "Local correction acceptance",
    });
    await fill({
      field: adjustment.getByLabel(copy.amount, { exact: true }),
      value: "7",
    });
    await adjustment
      .getByRole("button", { name: copy.adjust, exact: true })
      .click();
    await adjustment.getByRole("status").waitFor({ state: "visible", timeout });

    await page.goto(
      `${baseUrl}/admin/billing/workspaces/${encodeURIComponent(workspaceId)}?view=grants`,
    );
    const grantId = await queryLocalD1({
      sql: `select grantId from billing_fulfillment where id=${sqlStringLiteral(fulfillmentId)}`,
    });
    const row = page.getByRole("row").filter({ hasText: grantId });
    await expandPanel(row.getByRole("button").filter({ hasText: copy.revoke }).and(row.locator("[aria-expanded]")));
    const revoke = row.getByRole("form", { name: copy.revoke, exact: true });
    await fill({
      field: revoke.getByLabel(copy.reason, { exact: true }),
      value: "Local revocation acceptance",
    });
    await revoke
      .getByRole("button", { name: copy.revoke, exact: true })
      .click();
    await expect
      .poll(
        () =>
          queryLocalD1({
            sql: `select count(*) from billing_grant where grantId=${sqlStringLiteral(grantId)} and revokedAt is not null`,
          }),
        { timeout },
      )
      .toBe("1");
    await page.goto(
      `${baseUrl}/admin/billing/workspaces/${encodeURIComponent(workspaceId)}?view=events`,
    );
    await page
      .getByText("grant.revoked", { exact: true })
      .waitFor({ state: "visible", timeout });
  },
  scaleE2ETimeout(60_000),
);

async function previewGrant(form: Locator): Promise<void> {
  const page = form.page();
  const preview = form.getByRole("button").filter({ has: page.getByText(copy.preview, { exact: true }) });
  try {
    await preview.click();
  } catch (cause) {
    await mkdir("tmp/e2e", { recursive: true });
    await writeFile("tmp/e2e/billing-admin-grant-preview-failed.json", JSON.stringify({
      url: page.url(),
      forms: await form.evaluateAll((nodes) => nodes.map((node) => node.outerHTML)),
    }, null, 2));
    await page.screenshot({ path: "tmp/e2e/billing-admin-grant-preview-failed.png", fullPage: true });
    throw cause;
  }
}

async function catalogReturnTo(link: Locator): Promise<string | null> {
  const href = await link.getAttribute("href");
  return href ? new URL(href, baseUrl).searchParams.get("returnTo") : null;
}

async function expandPanel(header: Locator): Promise<void> {
  await hydrated(header);
  await header.page().evaluate(() => new Promise<void>((resolve) => {
    requestIdleCallback(() => resolve(), { timeout: 500 });
  }));
  if (await header.getAttribute("aria-expanded") !== "true") {
    await header.click();
  }
  await expect.poll(() => header.getAttribute("aria-expanded"), { timeout }).toBe("true");
}

async function signedInPage(path: string): Promise<Page> {
  context = await browser.newContext({ acceptDownloads: true });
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
  await page.waitForURL((url) => url.pathname === path, { timeout });
  return page;
}

async function fill({ field, value }: { field: Locator; value: string }) {
  await hydrated(field);
  await field.fill(value);
  await expect.poll(() => field.inputValue(), { timeout }).toBe(value);
}

async function hydrated(field: Locator) {
  await field.waitFor({ state: "visible", timeout });
  // Focus lets React activate a selectively hydrated route before input events.
  await field.focus({ timeout });
  await expect
    .poll(
      () =>
        field.evaluate((element) =>
          Object.keys(element).some((key) => key.startsWith("__reactProps$")),
        ),
      { timeout },
    )
    .toBe(true);
}
