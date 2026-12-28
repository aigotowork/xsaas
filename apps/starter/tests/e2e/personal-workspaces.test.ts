import { expect, test } from "vitest";
import { clickAppRole, expectAppPathname, expectAppRole, expectAppText, expectAppTextOneOf, expectNoAppText, navigateAppFrame } from "./app-frame";
import { createVerifiedUserInLocalD1, DEFAULT_MESSAGES, SEEDED_USER_PASSWORD, signInWithPassword } from "./auth-helpers";
import { queryLocalD1, sqlStringLiteral } from "./local-wrangler-state";
import { planWithMostSeats, TEAMS_COPY, uniqueSuffix } from "./team-helpers";
import { isSharedWorkspaceCreationEnabled } from "@xsaas/saas-server/modules/workspaces/policy/index.ts";
import { loadCatalog } from "@xsaas/i18n/message-catalogs.ts";
import { localizedPathname } from "@xsaas/i18n/localized-pathname.ts";
import { DEFAULT_LOCALE, ENABLED_LOCALES, type Locale } from "../../config/i18n/config";
import { scaleE2ETimeout } from "./e2e-environment.mjs";

const WORKSPACE_COPY = DEFAULT_MESSAGES.Client.Dashboard.Workspace;
const BILLING_COPY = DEFAULT_MESSAGES.Client.Dashboard.Billing;

// Both flag states assert a complete destination; the preview's runtime secrets determine billing.
test("hydrates one personal workspace and opens its billing without manual team creation", async () => {
  const email = `personal-owner-${uniqueSuffix()}@example.com`;
  await createVerifiedUserInLocalD1({ email });
  await signInWithPassword({ email, password: SEEDED_USER_PASSWORD });
  await expectAppRole("heading", WORKSPACE_COPY.personalName, { exact: true });
  const personal = await readPersonalWorkspace(email);
  expect(personal.split("|")).toHaveLength(3);
  expect(personal.split("|")[2]).toBe("1");

  await navigateAppFrame("/dashboard/billing");
  await expectAppPathname("/dashboard/billing");
  const billingState = await expectAppTextOneOf([WORKSPACE_COPY.billingDescription, BILLING_COPY.billingDisabledNotice]);
  await expectNoAppText(BILLING_COPY.subtitle, { exact: true });
  await expectNoAppText(TEAMS_COPY.createFirstTeam, { exact: true });
  await expectNoAppText(TEAMS_COPY.teamMembers, { exact: true });

  await navigateAppFrame(`/dashboard/teams/${personal.split("|")[1]}`);
  await expectAppPathname("/dashboard");
  await expectAppRole("heading", WORKSPACE_COPY.personalName, { exact: true });
  if (billingState === BILLING_COPY.billingDisabledNotice) {
    await expectNoAppText(DEFAULT_MESSAGES.Client.Sidebar.nav.billing, { exact: true });
  }

  if (isSharedWorkspaceCreationEnabled()) {
    await clickAppRole("button", WORKSPACE_COPY.switchWorkspace);
    await expectAppRole("menuitem", TEAMS_COPY.switcherAddTeam);
  } else {
    await expectNoAppText(DEFAULT_MESSAGES.Client.Sidebar.nav.teams, { exact: true });
    await navigateAppFrame("/dashboard/teams/create");
    await expectAppPathname("/dashboard");
    await navigateAppFrame("/dashboard/teams");
    await expectAppPathname("/dashboard");
  }

  await signInWithPassword({ email, password: SEEDED_USER_PASSWORD });
  expect(await readPersonalWorkspace(email)).toBe(personal);
}, scaleE2ETimeout(40_000));

test("preserves legacy shared billing and session switching independently of personal ownership", async () => {
  const email = `legacy-owner-${uniqueSuffix()}@example.com`;
  await createVerifiedUserInLocalD1({ email });
  const shared = await seedLegacySharedWorkspace(email);
  const originalBilling = await readSharedBilling(shared.id);

  await signInWithPassword({ email, password: SEEDED_USER_PASSWORD });
  await expectAppRole("heading", WORKSPACE_COPY.personalName, { exact: true });
  const personal = await readPersonalWorkspace(email);
  expect(personal.split("|")[2]).toBe("1");
  expect(await readSharedBilling(shared.id)).toBe(originalBilling);

  await clickAppRole("button", WORKSPACE_COPY.switchWorkspace);
  await clickAppRole("menuitem", shared.name);
  if (isSharedWorkspaceCreationEnabled()) {
    await expectAppRole("heading", shared.name, { exact: true });
    await navigateAppFrame("/dashboard");
    await expectAppRole("heading", shared.name, { exact: true });
    await navigateAppFrame("/dashboard/billing?source=workspace-switch");
    await expectAppPathname(`/dashboard/teams/${shared.slug}/billing`);
  } else {
    await expectAppPathname(`/dashboard/teams/${shared.slug}`);
    await expectAppText(TEAMS_COPY.teamMembers, { exact: true });
    await expectNoAppText(TEAMS_COPY.inviteMembers, { exact: true });
    await navigateAppFrame("/dashboard/teams");
    await expectAppText(shared.name, { exact: true });
    await expectNoAppText(TEAMS_COPY.createTeam, { exact: true });
    await expectAppText(WORKSPACE_COPY.historicalDescription, { exact: true });
    await navigateAppFrame("/dashboard/billing");
    await expectAppPathname("/dashboard/billing");
  }

  await navigateAppFrame(`/dashboard/teams/${shared.slug}/billing`);
  await expectAppPathname(`/dashboard/teams/${shared.slug}/billing`);
  await expectAppTextOneOf([BILLING_COPY.subtitle, BILLING_COPY.billingDisabledNotice]);
  expect(await readSharedBilling(shared.id)).toBe(originalBilling);

  if (isSharedWorkspaceCreationEnabled()) {
    await clickAppRole("button", WORKSPACE_COPY.switchWorkspace);
    await clickAppRole("menuitem", WORKSPACE_COPY.personalName);
    await expectAppPathname("/dashboard/billing");
    await expectAppTextOneOf([WORKSPACE_COPY.billingDescription, BILLING_COPY.billingDisabledNotice]);
    await clickAppRole("button", WORKSPACE_COPY.switchWorkspace);
    await clickAppRole("menuitem", shared.name);
    await expectAppPathname(`/dashboard/teams/${shared.slug}/billing`);
  }

  // Signing in starts another browser context and session; it must choose personal again.
  await signInWithPassword({ email, password: SEEDED_USER_PASSWORD });
  await expectAppRole("heading", WORKSPACE_COPY.personalName, { exact: true });
  await navigateAppFrame("/dashboard/billing");
  await expectAppPathname("/dashboard/billing");
  await expectAppTextOneOf([WORKSPACE_COPY.billingDescription, BILLING_COPY.billingDisabledNotice]);
  expect(await readPersonalWorkspace(email)).toBe(personal);
  expect(await readSharedBilling(shared.id)).toBe(originalBilling);
}, scaleE2ETimeout(50_000));

test.each(ENABLED_LOCALES)("keeps personal workspace labels and billing in locale %s", async (locale) => {
  const email = `personal-locale-${uniqueSuffix()}@example.com`;
  await createVerifiedUserInLocalD1({ email });
  await signInWithPassword({ email, password: SEEDED_USER_PASSWORD });
  await assertLocalizedPersonalBilling(locale);
});

async function assertLocalizedPersonalBilling(locale: Locale) {
  const messages = await loadCatalog(locale);
  await navigateAppFrame(localizedPathname({ pathname: "/dashboard", locale }));
  await expectAppRole("heading", messages.Client.Dashboard.Workspace.personalName, { exact: true });
  await navigateAppFrame(localizedPathname({ pathname: "/dashboard/billing", locale }));
  await expectAppPathname(localizedPathname({ pathname: "/dashboard/billing", locale }));
  await expectAppTextOneOf([
    messages.Client.Dashboard.Workspace.billingDescription,
    messages.Client.Dashboard.Billing.billingDisabledNotice,
  ]);
  if (locale !== DEFAULT_LOCALE) {
    await expectNoAppText(WORKSPACE_COPY.personalName, { exact: true });
  }
}

function readPersonalWorkspace(email: string) {
  return queryLocalD1({
    sql: `select t.id, t.slug, count(tm.id) from team t join user u on u.id = t.personalOwnerId join team_membership tm on tm.teamId = t.id and tm.userId = u.id and tm.roleId = 'owner' and tm.isSystemRole = 1 and tm.isActive = 1 where u.email = ${sqlStringLiteral(email)} group by t.id, t.slug;`,
  });
}

function readSharedBilling(teamId: string) {
  return queryLocalD1({
    sql: `select personalOwnerId, stripeCustomerId, stripeSubscriptionId, subscriptionPlanId, subscriptionStatus, (select count(*) from team_membership where teamId = team.id) from team where id = ${sqlStringLiteral(teamId)};`,
  });
}

async function seedLegacySharedWorkspace(email: string) {
  const suffix = uniqueSuffix();
  const id = `team_e2e_legacy_${suffix}`;
  const name = `Legacy workspace ${suffix}`;
  const slug = `legacy-${suffix}`;
  const now = Math.floor(Date.now() / 1_000);
  const ownerId = await queryLocalD1({ sql: `select id from user where email = ${sqlStringLiteral(email)};` });
  await queryLocalD1({
    sql: `insert into team (id, name, slug, createdAt, updatedAt, updateCounter, personalOwnerId, subscriptionPlanId, subscriptionStatus, subscriptionInterval, planExpiresAt, stripeCustomerId, stripeSubscriptionId, cancelAtPeriodEnd) values (${sqlStringLiteral(id)}, ${sqlStringLiteral(name)}, ${sqlStringLiteral(slug)}, ${now}, ${now}, 0, null, ${sqlStringLiteral(planWithMostSeats.id)}, 'active', 'month', ${now + 86_400 * 30}, ${sqlStringLiteral(`cus_e2e_${suffix}`)}, ${sqlStringLiteral(`sub_e2e_${suffix}`)}, 0);`,
  });
  await queryLocalD1({
    sql: `insert into team_membership (id, teamId, userId, roleId, isSystemRole, isActive, joinedAt, createdAt, updatedAt, updateCounter) values (${sqlStringLiteral(`tmem_e2e_legacy_${suffix}`)}, ${sqlStringLiteral(id)}, ${sqlStringLiteral(ownerId)}, 'owner', 1, 1, ${now}, ${now}, ${now}, 0);`,
  });
  return { id, name, slug };
}
