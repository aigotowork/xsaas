import { beforeEach, expect, test } from "vitest";
import { isSharedWorkspaceCreationEnabled } from "@xsaas/saas-server/modules/workspaces/policy/index.ts";
import { clickAppRole, expectAppPathnameNot, expectAppPathnameStartsWith, expectAppPathname, expectAppText, expectAppToast, expectNoAppText, fillAppPlaceholder, getAppCurrentPathname, navigateAppFrame } from "./app-frame";
import { createVerifiedUserInLocalD1, SEEDED_USER_PASSWORD, signInWithPassword } from "./auth-helpers";
import { queryLocalD1, sqlStringLiteral } from "./local-wrangler-state";
import { createOwnerAndTeam, grantTeamSeatHeadroom, planWithMostSeats, seedPendingInvitation, TEAMS_COPY, uniqueSuffix } from "./team-helpers";
import { SYSTEM_ROLES_ENUM } from "@xsaas/saas-server/modules/teams/policy/team-roles.ts";
import { DEFAULT_LOCALE } from "../../config/i18n/config";
import { getTranslator } from "@xsaas/i18n/translator.ts";

const maxTeamCreatePhaseCheckpoints = 24;
const formatTeamsCopy = await getTranslator({
  locale: DEFAULT_LOCALE,
  namespace: "Client.Dashboard.Teams",
});

beforeEach((context) => {
  if (!isSharedWorkspaceCreationEnabled()) {
    context.skip();
  }
});

test("creates a team and persists it in the authenticated teams flow", async ({ onTestFailed, onTestFinished, signal }) => {
  const startedAt = Date.now();
  const checkpoints = [{ phase: "owner_fixture", elapsedMs: 0 }];
  let abortedAtMs: number | null = null;
  const captureAbort = () => { abortedAtMs = Date.now() - startedAt; };
  signal.addEventListener("abort", captureAbort, { once: true });
  onTestFinished(() => { signal.removeEventListener("abort", captureAbort); });
  onTestFailed(() => {
    console.info(`[E2E team-create phases] ${JSON.stringify({ elapsedMs: abortedAtMs ?? Date.now() - startedAt, checkpoints })}`);
  });
  function phase(name: string) {
    if (!signal.aborted && checkpoints.length < maxTeamCreatePhaseCheckpoints) {
      checkpoints.push({ phase: name, elapsedMs: Date.now() - startedAt });
    }
  }
  const email = `team-owner-${Date.now()}@example.com`;
  const teamName = `E2E Launch Squad ${Date.now()}`;
  const expectedTeamPathname = `/dashboard/teams/${teamName.toLowerCase().replaceAll(" ", "-")}`;
  const description = "Owns the launch checklist for the e2e suite.";
  const inviteeEmail = `team-invitee-${Date.now()}@example.com`;

  await createVerifiedUserInLocalD1({
    email,
    firstName: "Team",
    lastName: "Owner",
  });

  phase("owner_sign_in");
  await signInWithPassword({
    email,
    password: SEEDED_USER_PASSWORD,
    redirectPath: "/dashboard/teams/create",
  });

  phase("create_navigation");
  await navigateAppFrame("/dashboard/teams/create", {
    waitForNetworkIdle: true,
  });

  phase("create_form");
  await fillAppPlaceholder(TEAMS_COPY.formNamePlaceholder, teamName);
  await fillAppPlaceholder(TEAMS_COPY.formDescriptionPlaceholder, description);
  phase("create_submit");
  await clickAppRole("button", TEAMS_COPY.createTeam);

  phase("create_result");
  await expectAppPathnameNot("/dashboard/teams/create");
  await expectAppPathnameStartsWith("/dashboard/teams/");
  expect(getAppCurrentPathname()).toBe(expectedTeamPathname);
  await expectAppText(teamName, { exact: true });
  await expectAppText(description, { exact: true });
  await expectAppText(TEAMS_COPY.teamMembers, { exact: true });
  await expectAppText(email, { exact: true });
  // The "your role" card prints the session role id, not a catalog label.
  await expectAppText(SYSTEM_ROLES_ENUM.OWNER, { exact: true });

  phase("membership_read");
  const teamId = await queryLocalD1({
    sql: `select id from team where slug = ${sqlStringLiteral(expectedTeamPathname.split("/").at(-1)!)};`,
  });
  const ownerId = await queryLocalD1({
    sql: `select userId from team_membership where teamId = ${sqlStringLiteral(teamId)} and roleId = 'owner';`,
  });
  phase("revoke_invitation_fixture");
  await seedPendingInvitation({
    email: inviteeEmail,
    invitedBy: ownerId,
    rawToken: `revoke-token-${Date.now()}`,
    teamId,
  });

  phase("pending_invitation_navigation");
  await navigateAppFrame(expectedTeamPathname, { waitForNetworkIdle: true });
  phase("pending_invitation_render");
  await expectAppText(TEAMS_COPY.pendingInvitationsTitle, { exact: true });
  await expectAppText(inviteeEmail, { exact: true });
  await expectAppText(TEAMS_COPY.columnExpires, { exact: true });
  await expectAppText(TEAMS_COPY.statusPending, { exact: true });

  phase("revoke_open");
  await clickAppRole("button", formatTeamsCopy("revokeInvitationFor", { email: inviteeEmail }), {
    exact: true,
  });
  phase("revoke_confirm");
  await clickAppRole("button", TEAMS_COPY.revokeInvitation, { exact: true });
  phase("revoke_result");
  await expectAppText(TEAMS_COPY.toastRevokeInvitationSuccess, { exact: true });
  await expectNoAppText(inviteeEmail, { exact: true });
  await expectNoAppText(TEAMS_COPY.pendingInvitationsTitle, { exact: true });

  const teamPathname = getAppCurrentPathname();
  expect(teamPathname).toBe(expectedTeamPathname);

  phase("team_list_navigation");
  await navigateAppFrame("/dashboard/teams", { waitForNetworkIdle: true });

  phase("team_list_render");
  await expectAppText(TEAMS_COPY.title, { exact: true });
  await expectAppText(teamName, { exact: true });

  phase("team_detail_navigation");
  await navigateAppFrame(teamPathname);

  phase("team_detail_render");
  await expectAppPathnameStartsWith(expectedTeamPathname);
  await expectAppText(teamName, { exact: true });

  phase("invitee_fixture");
  await createVerifiedUserInLocalD1({
    email: inviteeEmail,
    firstName: "Invited",
    lastName: "Member",
  });
  const acceptanceToken = `accept-token-${Date.now()}`;
  phase("accept_invitation_fixture");
  await seedPendingInvitation({
    email: inviteeEmail,
    invitedBy: ownerId,
    rawToken: acceptanceToken,
    teamId,
  });

  phase("invitee_sign_in");
  await signInWithPassword({
    email: inviteeEmail,
    password: SEEDED_USER_PASSWORD,
  });
  phase("accept_invitation_navigation");
  await navigateAppFrame(`/team-invite?token=${encodeURIComponent(acceptanceToken)}`);
  phase("accept_invitation_render");
  await expectAppPathname(expectedTeamPathname);
  await expectAppText(teamName, { exact: true });
});

// Skipped only if a downstream template collapses every plan to a single seat, which would
// make inviting anyone impossible by design.
test.skipIf(planWithMostSeats.seats < 2)("invites a member through the modal and lists the pending invitation", async () => {
  const { teamId, teamPathname } = await createOwnerAndTeam({ label: "InviteUI" });
  const inviteeEmail = `ui-invitee-${uniqueSuffix()}@example.com`;

  await grantTeamSeatHeadroom({ teamId, planId: planWithMostSeats.id });
  await navigateAppFrame(teamPathname, { waitForNetworkIdle: true });

  await clickAppRole("button", TEAMS_COPY.inviteMembers);
  await fillAppPlaceholder(TEAMS_COPY.inviteEmailPlaceholder, inviteeEmail);
  await clickAppRole("button", TEAMS_COPY.sendInvitation);
  await expectAppToast(TEAMS_COPY.toastInviteSuccess);

  // The pending list is server-rendered, so reload to assert it deterministically after refresh.
  await navigateAppFrame(teamPathname, { waitForNetworkIdle: true });
  await expectAppText(TEAMS_COPY.pendingInvitationsTitle, { exact: true });
  await expectAppText(inviteeEmail, { exact: true });
  await expectAppText(TEAMS_COPY.statusPending, { exact: true });

  const pendingCount = await queryLocalD1({
    sql: `select count(*) from team_invitation where teamId = ${sqlStringLiteral(teamId)} and email = ${sqlStringLiteral(inviteeEmail)} and acceptedAt is null;`,
  });
  expect(Number(pendingCount)).toBe(1);
});
