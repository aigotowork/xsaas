/** @aiPurpose Cover the staff SEO investigation path, explicit checks, locale support and access refusal against real providers. */
import { assert, expect, test } from "vitest";

import { SESSION_COOKIE_NAME } from "@xsaas/app/config/constants.ts";
import { DEFAULT_LOCALE, ENABLED_LOCALES } from "@xsaas/app/config/i18n/config.ts";
import { localizedPathname } from "@xsaas/i18n/localized-pathname.ts";
import { loadCatalog } from "@xsaas/i18n/message-catalogs.ts";
import { adminSeoCandidateQuerySchema, adminSeoPagesHref, adminSeoReturnHref, parseAdminSeoQuery } from "@xsaas/saas-server/modules/seo/schemas/admin-seo-query.schema.ts";

import { clickAppRole, clickHydratedLocator, expectAppPathname, expectAppRole, expectAppText, expectNoAppText, fetchAppPath, getAppCookie, getAppPage, navigateAppFrame } from "./app-frame";
import { SEEDED_ADMIN_EMAIL, SEEDED_MEMBER_EMAIL, SEEDED_USER_PASSWORD, signInWithPassword } from "./auth-helpers";
import { scaleE2ETimeout } from "./e2e-environment.mjs";

test.each(ENABLED_LOCALES)("investigates a real candidate and retains explicit evidence only on the current page in %s", async (locale) => {
  const messages = await loadCatalog(locale);
  const copy = messages.Client.Admin.Seo;
  const path = localizedPathname({ pathname: "/admin/seo", locale });
  await signInWithPassword({ email: SEEDED_ADMIN_EMAIL, password: SEEDED_USER_PASSWORD });
  await navigateAppFrame(path);
  await expectAppRole("heading", copy.title, { exact: true });
  await expectAppText(copy.officialUnavailable, { exact: true });

  const pagesPath = localizedPathname({ pathname: "/admin/seo/pages", locale });
  await navigateAppFrame(`${pagesPath}?publication=published`);
  await expectAppRole("heading", copy.pages, { exact: true });
  await clickAppRole("button", copy.directoryBasis, { exact: true });
  await expectAppText(copy.liveBasisHelp, { exact: true });
  await clickAppRole("heading", copy.pages, { exact: true });
  const session = await getAppCookie(SESSION_COOKIE_NAME);
  expect(session).toBeTruthy();
  const response = await fetchAppPath(`${pagesPath}?publication=published`, { headers: { Cookie: `${SESSION_COOKIE_NAME}=${session}` } });
  expect(response.status).toBe(200);
  await response.text();
  const page = getAppPage();
  const candidateLink = page.locator('a[href*="/admin/seo/pages/detail?"][href*="kind=code"]').first();
  await candidateLink.waitFor();
  const detailLink = await candidateLink.getAttribute("href");
  expect(detailLink).toBeTruthy();
  if (!detailLink) {
    throw new Error("No stable code candidate detail link was rendered");
  }
  const detailUrl = new URL(detailLink, page.url());
  expect(detailUrl.origin).toBe(new URL(page.url()).origin);
  expect(detailUrl.pathname).toBe(localizedPathname({ pathname: "/admin/seo/pages/detail", locale }));
  expect(detailUrl.hash).toBe("");
  for (const key of ["kind", "sourceId", "recordId", "contentLocale", "return"]) {
    expect(detailUrl.searchParams.getAll(key)).toHaveLength(1);
  }
  const candidate = adminSeoCandidateQuerySchema.parse(Object.fromEntries(detailUrl.searchParams));
  expect(candidate.kind).toBe("code");
  const published = parseAdminSeoQuery({ publication: "published" });
  assert(published.success);
  expect(adminSeoReturnHref({
    value: detailUrl.searchParams.get("return") ?? undefined,
    omitted: detailUrl.searchParams.get("returnOmitted") ?? undefined,
  })).toEqual({ href: adminSeoPagesHref(published.data), lost: false });
  const detailPath = `${detailUrl.pathname}${detailUrl.search}`;
  await clickHydratedLocator(candidateLink);
  await expectAppPathname(detailUrl.pathname);
  await expectAppText(copy.sourceLocation, { exact: true });
  await expectAppText(copy.officialUnavailable, { exact: true });
  await expectAppText(copy.notObserved, { exact: true });
  await expectAppRole("link", copy.openConfiguration, { exact: true });
  await clickAppRole("link", copy.openConfiguration, { exact: true });
  await expectAppPathname(localizedPathname({ pathname: "/admin/config", locale }));
  await expectAppRole("heading", messages.Client.Admin.Config.title, { exact: true });
  await navigateAppFrame(detailPath);

  // One locale exercises the shared HTTP action so a locale sweep does not exhaust the live admin quota.
  if (locale === DEFAULT_LOCALE) {
    await clickAppRole("button", copy.Checks.checkPages, { exact: true });
    await expectSeoResponse(copy.Checks.reportTitle);
    await expectAppText(copy.Checks.completionMeaning, { exact: true });
    await expectAppRole("button", copy.Checks.download, { exact: true });
    await expectAppRole("button", copy.Checks.recheck, { exact: true });
    await navigateAppFrame(detailPath);
    await expectNoAppText(copy.Checks.reportTitle, { exact: true });
    await expectAppRole("button", copy.Checks.checkPages, { exact: true });
  }

  await navigateAppFrame(`${pagesPath}?view=tree`);
  await expectAppText(copy.treeHelp, { exact: true });
  await navigateAppFrame(localizedPathname({ pathname: "/admin/seo/checks", locale }));
  await expectAppRole("heading", copy.Checks.rulesTitle, { exact: true });
  // AntD includes the expand icon's accessible state label in the Collapse button name.
  await clickAppRole("button", copy.Checks.httpEvidence);
  await expectAppText(copy.Checks.noHttpEvidence, { exact: true });
  const sitemapPath = localizedPathname({ pathname: "/admin/seo/sitemap", locale });
  await navigateAppFrame(sitemapPath);
  await expectAppText(copy.Checks.expectedXml, { exact: true });
  await expectAppRole("link", copy.Checks.openXml, { exact: true });
  await expectAppRole("button", copy.Checks.checkXml, { exact: true });
  await expectNoAppText(copy.Checks.observedAt, { exact: true });
  if (locale === DEFAULT_LOCALE) {
    await clickAppRole("button", copy.Checks.checkXml, { exact: true });
    await expectSeoResponse(copy.Checks.observedAt);
    await expectAppRole("button", copy.Checks.download, { exact: true });
    await navigateAppFrame(sitemapPath);
    await expectNoAppText(copy.Checks.observedAt, { exact: true });
  }
}, scaleE2ETimeout(90_000));

test("rejects ambiguous candidate identities and unsafe directory parameters visibly", async () => {
  const copy = (await loadCatalog(DEFAULT_LOCALE)).Client.Admin.Seo;
  await signInWithPassword({ email: SEEDED_ADMIN_EMAIL, password: SEEDED_USER_PASSWORD });
  for (const path of [
    "/admin/seo/pages?page=9007199254740992",
    "/admin/seo/pages?view=list&view=tree",
    `/admin/seo/pages/detail?kind=code&kind=cms&sourceId=code&recordId=anything&contentLocale=${DEFAULT_LOCALE}`,
  ]) {
    await navigateAppFrame(path);
    await expectAppText(copy.invalidQuery, { exact: true });
  }
});

const SEO_PATHS = ["/admin/seo", "/admin/seo/pages", "/admin/seo/pages/detail", "/admin/seo/sitemap", "/admin/seo/checks"];

test.each(SEO_PATHS)("refuses anonymous SEO data at %s", async (path) => {
  const response = await fetchAppPath(path, { redirect: "manual" });
  expect([302, 303, 307, 308]).toContain(response.status);
  expect(response.headers.get("location")).toBeTruthy();
});

test("refuses member HTML and RSC requests before exposing the directory", async () => {
  await signInWithPassword({ email: SEEDED_MEMBER_EMAIL, password: SEEDED_USER_PASSWORD });
  const session = await getAppCookie(SESSION_COOKIE_NAME);
  expect(session).toBeTruthy();
  for (const path of SEO_PATHS) {
    for (const rsc of [false, true]) {
      const response = await fetchAppPath(path, {
        redirect: "manual",
        headers: { Cookie: `${SESSION_COOKIE_NAME}=${session}`, ...(rsc ? { RSC: "1" } : {}) },
      });
      expect([302, 303, 307, 308]).toContain(response.status);
    }
  }
});

async function expectSeoResponse(text: string) {
  await expect.poll(async () => {
    try {
      await expectAppText(text, { exact: true });
      return true;
    } catch {
      return false;
    }
  }, { timeout: scaleE2ETimeout(20_000), interval: 100 }).toBe(true);
}
