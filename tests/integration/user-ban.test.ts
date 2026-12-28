/// <reference types="@cloudflare/vitest-plugin/types" />
import { createApplicationSessionIdentityReader } from "@xsaas/saas-server/composition/identity/session.ts";

// A ban is only real where it is checked, so this is where the feature is actually proven: real
// Miniflare D1 and KV, the real revocation order, and the native email acceptance payloads.
//
// Provider calls and email acceptance use application fixtures. D1/KV account state and
// revocation order remain real; provider/delivery behavior has its own suites.

import { beforeEach, describe, expect, test, vi } from "vitest";
import { env } from "cloudflare:workers";

const { stripeState, connectedAppsState, sessionState, enqueueRetryMock, queueSendMock } = vi.hoisted(() => ({
  stripeState: {
    cancelCalls: [] as { id: string; params: unknown }[],
    failNext: new Set<string>(),
    // Subscription id -> the team it belongs to, so the fake can return a snapshot
    // `reconcileTeamFromSubscription` can resolve, exactly as Stripe's own would.
    teamBySubscription: new Map<string, string>(),
  },
  connectedAppsState: {
    grants: [] as { grantId: string; clientId: string }[],
    revoked: [] as string[],
  },
  // How many session deletes must reject before the real one runs again, so a test can leave a ban
  // half finished and prove the next ban repairs it.
  sessionState: { failDeletes: 0 },
  enqueueRetryMock: vi.fn(async () => undefined),
  queueSendMock: vi.fn(),
}));

function canceledSubscription(id: string) {
  const teamId = stripeState.teamBySubscription.get(id);

  return {
    id,
    object: "subscription",
    status: "canceled",
    customer: teamId ? `cus_${teamId}` : null,
    metadata: teamId ? { teamId } : {},
    items: { data: [] },
    cancel_at_period_end: false,
  };
}

vi.mock("@xsaas/saas-server/modules/billing/stripe.ts", () => ({
  getStripe: async () => ({
    subscriptions: {
      cancel: async (id: string, params: unknown) => {
        stripeState.cancelCalls.push({ id, params });

        if (stripeState.failNext.has(id)) {
          throw new Error(`Stripe is unreachable for ${id}`);
        }

        return canceledSubscription(id);
      },
      retrieve: async (id: string) => canceledSubscription(id),
    },
    invoices: { list: async () => ({ data: [] }) },
  }),
}));

vi.mock("@xsaas/saas-server/composition/identity/oauth.ts", () => ({ createApplicationOAuthService: () => ({
  listConnectedAppsForUser: async () => connectedAppsState.grants,
  revokeAllOAuthGrantsForUser: async () => {
    for (const grant of connectedAppsState.grants) {
      connectedAppsState.revoked.push(grant.grantId);
    }
    return connectedAppsState.grants.length;
  },
}) }));
vi.mock("@xsaas/saas-server/composition/scheduler/index.ts", () => ({ createApplicationSchedulerService: () => ({
  enqueueBillingCancelSubscription: enqueueRetryMock,
  enqueueTeamSessionsRefresh: async () => undefined,
}) }));

// Keep the real native lifecycle; wrap only the failure requested by the retry scenario.
vi.mock("@xsaas/saas-server/composition/identity/session-lifecycle.ts", async (importOriginal) => {
  const original = await importOriginal<typeof import("@xsaas/saas-server/composition/identity/session-lifecycle.ts")>();
  return {
    ...original,
    createApplicationSessionLifecycle: () => {
      const lifecycle = original.createApplicationSessionLifecycle();
      return { ...lifecycle, async deleteAllSessionsOfUser(userId: string) {
        if (sessionState.failDeletes > 0) {
          sessionState.failDeletes -= 1;
          throw new Error("D1 session deletion is unreachable");
        }
        await lifecycle.deleteAllSessionsOfUser(userId);
      } };
    },
  };
});

// Acceptance and payloads are observed here; R2/Queue/claim behavior belongs to Email.
vi.mock("@xsaas/saas-server/composition/communications/email.ts", async () => {
  const { createTransactionalEmails } = await import("@xsaas/saas-server/modules/email/outbound/transactional.ts");
  return { createApplicationEmailService: () => ({ transactional: createTransactionalEmails({
    submitTransactionalEmail: queueSendMock,
  }) }) };
});

import { eq } from "drizzle-orm";

import { ROLES_ENUM } from "@xsaas/saas-server/modules/identity/policy/roles.ts";
import { SYSTEM_ROLES_ENUM } from "@xsaas/saas-server/modules/teams/policy/team-roles.ts";
import { getDB } from "@xsaas/saas-cloudflare/database/index.ts";
import { apiKeyTable, authSessionTable, teamInvitationTable, teamMembershipTable, teamTable, userTable } from "@xsaas/app/db/schema.ts";
import { DEFAULT_PLAN_ID, PAID_PLAN_IDS } from "@xsaas/app/config/constants/plans.ts";
import { createApplicationAccountBanAdministration } from "@xsaas/saas-server/composition/identity/index.ts";
import { EMAIL_TEMPLATE_TYPES, renderTransactionalEmail } from "@xsaas/saas-server/modules/email/index.ts";
import { getApiKeyPrincipal } from "@xsaas/saas-server/composition/identity/api-key-principal.ts";
import { generateApiKey } from "@xsaas/saas-server/modules/api-keys/format.ts";
import { createApplicationPersonalWorkspaceService } from "@xsaas/saas-server/composition/teams/workspaces.ts";

import { createNativeSession, getCurrentSessionForCookie } from "./helpers/session-probe";

const db = getDB();
const PAID_PLAN_ID = PAID_PLAN_IDS[0];

let seq = 0;
function uid(prefix: string): string {
  seq += 1;
  return `${prefix}_${Date.now().toString(36)}_${seq}`;
}

async function clearRows(): Promise<void> {
  await env.D1_DB.batch([
    env.D1_DB.prepare("DELETE FROM user_ban_event"),
    env.D1_DB.prepare("DELETE FROM api_key"),
    env.D1_DB.prepare("DELETE FROM team_invitation"),
    env.D1_DB.prepare("DELETE FROM team_membership"),
    env.D1_DB.prepare("DELETE FROM team"),
    env.D1_DB.prepare("DELETE FROM user"),
  ]);

  const keys = await env.KV_STORE.list();
  await Promise.all(keys.keys.map((key) => env.KV_STORE.delete(key.name)));
}

async function seedUser({
  role = ROLES_ENUM.USER,
  email,
}: { role?: string; email?: string | null } = {}): Promise<string> {
  const userId = uid("usr");

  await db.insert(userTable).values({
    id: userId,
    email: email === null ? null : email ?? `${userId}@example.com`,
    emailVerified: true, emailVerifiedAt: new Date(),
    firstName: "Test",
    role: role as typeof ROLES_ENUM.USER,
  });

  return userId;
}

async function seedTeam({
  ownerId,
  subscriptionId,
}: {
  ownerId?: string;
  subscriptionId?: string | null;
} = {}): Promise<string> {
  const teamId = uid("team");

  await db.insert(teamTable).values({
    id: teamId,
    name: "Acme",
    slug: teamId,
    subscriptionPlanId: subscriptionId ? PAID_PLAN_ID : DEFAULT_PLAN_ID,
    subscriptionStatus: subscriptionId ? "active" : null,
    stripeCustomerId: subscriptionId ? `cus_${teamId}` : null,
    stripeSubscriptionId: subscriptionId ?? null,
  });

  if (subscriptionId) {
    stripeState.teamBySubscription.set(subscriptionId, teamId);
  }

  if (ownerId) {
    await addMember({ teamId, userId: ownerId, roleId: SYSTEM_ROLES_ENUM.OWNER });
  }

  return teamId;
}

async function addMember({
  teamId,
  userId,
  roleId,
}: {
  teamId: string;
  userId: string;
  roleId: string;
}): Promise<void> {
  await db.insert(teamMembershipTable).values({
    id: uid("tmem"),
    teamId,
    userId,
    roleId,
    isSystemRole: 1,
    isActive: 1,
  });
}

// Generated rather than hand-built: `looksLikeApiKey` checks the wire format's checksum offline,
// so a made-up string is refused before any lookup and would make the "before" assertion vacuous.
async function seedApiKey({
  userId,
  expiresAt,
  revokedAt,
}: {
  userId: string;
  expiresAt?: Date;
  revokedAt?: Date;
}): Promise<{ secret: string; keyHash: string }> {
  const { secret, hash, prefix, last4 } = await generateApiKey();

  await db.insert(apiKeyTable).values({
    id: uid("akey"),
    userId,
    name: "Integration key",
    keyHash: hash,
    keyPrefix: prefix,
    last4,
    scopes: ["teams:read"],
    expiresAt: expiresAt ?? null,
    revokedAt: revokedAt ?? null,
  });

  return { secret, keyHash: hash };
}

/** Every durable email command accepted for the ban or unban, in order. */
function queuedEmails() {
  return queueSendMock.mock.calls.map(([input]) => input as { payload: { template: string; data: Record<string, unknown> } });
}

const BAN_INPUT = { internalReason: "Card testing", sendEmail: false, externalReason: undefined };

beforeEach(async () => {
  await clearRows();
  stripeState.cancelCalls = [];
  stripeState.failNext = new Set();
  stripeState.teamBySubscription = new Map();
  connectedAppsState.grants = [];
  connectedAppsState.revoked = [];
  sessionState.failDeletes = 0;
  vi.clearAllMocks();
});

describe("banning an account", () => {
  test("revokes every API key, deletes every session, and refuses the key afterwards", async () => {
    const userId = await seedUser();
    const { secret } = await seedApiKey({ userId });
    const { session, cookie } = await createNativeSession(userId);

    // Both credentials resolve before the ban, so the refusal assertions prove revocation.
    expect(await getApiKeyPrincipal({ secret: secret, identity: createApplicationSessionIdentityReader() })).not.toBeNull();
    expect(await getCurrentSessionForCookie(cookie)).toMatchObject({ id: session.id });

    const result = await createApplicationAccountBanAdministration().banUser({ userId, ...BAN_INPUT, actorUserId: null });

    expect(result.revokedApiKeyCount).toBe(1);
    expect(await getApiKeyPrincipal({ secret: secret, identity: createApplicationSessionIdentityReader() })).toBeNull();
    expect(await getCurrentSessionForCookie(cookie)).toBeNull();
    expect(await db.query.authSessionTable.findFirst({ where: { id: session.id } })).toBeUndefined();

    const keys = await db.query.apiKeyTable.findMany({ where: { userId } });
    expect(keys.every((key) => key.revokedAt !== null)).toBe(true);
  });

  // One rule for the preview and the ban: every row the user holds. An expired key and a revoked
  // leftover from a failed delete are both taken, and both are counted.
  test("deletes and counts an expired key and a revoked leftover too", async () => {
    const userId = await seedUser();
    await seedApiKey({ userId });
    await seedApiKey({ userId, expiresAt: new Date(Date.now() - 60_000) });
    await seedApiKey({ userId, revokedAt: new Date(Date.now() - 60_000) });

    const impact = await createApplicationAccountBanAdministration().getUserBanImpact({ userId });
    expect(impact.apiKeyCount).toBe(3);

    const result = await createApplicationAccountBanAdministration().banUser({ userId, ...BAN_INPUT, actorUserId: null });

    expect(result.revokedApiKeyCount).toBe(3);
    expect(await db.query.apiKeyTable.findMany({ where: { userId } })).toEqual([]);
  });

  test("revokes every OAuth grant", async () => {
    const userId = await seedUser();
    connectedAppsState.grants = [
      { grantId: "grant-1", clientId: "client-1" },
      { grantId: "grant-2", clientId: "client-2" },
    ];

    const result = await createApplicationAccountBanAdministration().banUser({ userId, ...BAN_INPUT, actorUserId: null });

    expect(result.revokedGrantCount).toBe(2);
    expect(connectedAppsState.revoked.sort()).toEqual(["grant-1", "grant-2"]);
  });

  test("revokes the pending invitations the banned user sent, and nobody else's", async () => {
    const userId = await seedUser();
    const otherId = await seedUser();
    const teamId = await seedTeam({ ownerId: userId });

    await db.insert(teamInvitationTable).values([
      {
        id: uid("tinv"),
        teamId,
        email: "invitee@example.com",
        roleId: SYSTEM_ROLES_ENUM.MEMBER,
        token: uid("tok"),
        invitedBy: userId,
        expiresAt: new Date(Date.now() + 86_400_000),
      },
      {
        id: uid("tinv"),
        teamId,
        email: "other@example.com",
        roleId: SYSTEM_ROLES_ENUM.MEMBER,
        token: uid("tok"),
        invitedBy: otherId,
        expiresAt: new Date(Date.now() + 86_400_000),
      },
    ]);

    const result = await createApplicationAccountBanAdministration().banUser({ userId, ...BAN_INPUT, actorUserId: null });

    expect(result.revokedInvitationCount).toBe(1);
    const remaining = await db.query.teamInvitationTable.findMany({});
    expect(remaining.map((row) => row.invitedBy)).toEqual([otherId]);
  });

  test("refuses a native session write that races a ban by reading the live user", async () => {
    const userId = await seedUser();
    const { session, cookie } = await createNativeSession(userId);
    const stored = await db.query.authSessionTable.findFirst({ where: { id: session.id } });
    if (!stored) {
      throw new Error("Missing fixture session");
    }
    await createApplicationAccountBanAdministration().banUser({ userId, ...BAN_INPUT, actorUserId: null });

    // Recreate the native row after cleanup to represent an in-flight write landing late.
    const { id: __id, ...racedSession } = stored;
    await db.insert(authSessionTable).values(racedSession);
    expect(await db.query.authSessionTable.findMany({ where: { userId } })).toHaveLength(1);

    expect(await getCurrentSessionForCookie(cookie)).toBeNull();
    expect(await db.query.authSessionTable.findMany({ where: { userId } })).toHaveLength(0);
  });
});

describe("banning an account that owns teams", () => {
  test("cancels personal billing without touching a joined team's subscription and keeps ownership after unban", async () => {
    const userId = await seedUser();
    const personal = await createApplicationPersonalWorkspaceService().ensurePersonalWorkspace({ userId });
    expect(personal).not.toBeNull();
    if (!personal) {
      throw new Error("A verified account needs its personal workspace");
    }

    const personalSubscriptionId = `sub_${personal.id}`;
    stripeState.teamBySubscription.set(personalSubscriptionId, personal.id);
    await db.update(teamTable).set({
      subscriptionPlanId: PAID_PLAN_ID,
      subscriptionStatus: "active",
      stripeCustomerId: `cus_${personal.id}`,
      stripeSubscriptionId: personalSubscriptionId,
    }).where(eq(teamTable.id, personal.id));
    const sharedOwnerId = await seedUser();
    const sharedId = await seedTeam({ ownerId: sharedOwnerId, subscriptionId: "sub_joined_personal_owner" });
    await addMember({ teamId: sharedId, userId, roleId: SYSTEM_ROLES_ENUM.MEMBER });

    const result = await createApplicationAccountBanAdministration().banUser({ userId, ...BAN_INPUT, actorUserId: null });
    expect(result.cancelledSubscriptionCount).toBe(1);
    expect(stripeState.cancelCalls.map((call) => call.id)).toEqual([personalSubscriptionId]);
    await createApplicationAccountBanAdministration().unbanUser({ userId, internalReason: "Appeal accepted", sendEmail: false, actorUserId: null });

    const restored = await createApplicationPersonalWorkspaceService().ensurePersonalWorkspace({ userId });
    expect(restored).toMatchObject({
      id: personal.id,
      personalOwnerId: userId,
      stripeCustomerId: `cus_${personal.id}`,
      stripeSubscriptionId: null,
      subscriptionPlanId: DEFAULT_PLAN_ID,
    });
    expect(await db.query.teamTable.findFirst({ where: { id: sharedId } }))
      .toMatchObject({ stripeSubscriptionId: "sub_joined_personal_owner", subscriptionStatus: "active" });
    expect(await db.query.teamMembershipTable.findFirst({ where: { teamId: personal.id, userId } }))
      .toMatchObject({ roleId: SYSTEM_ROLES_ENUM.OWNER, isSystemRole: 1, isActive: 1 });
  });

  test("cancels an owned team's subscription with the revenue-preserving parameters", async () => {
    const userId = await seedUser();
    const teamId = await seedTeam({ ownerId: userId, subscriptionId: "sub_owned" });

    const result = await createApplicationAccountBanAdministration().banUser({ userId, ...BAN_INPUT, actorUserId: null });

    expect(result.cancelledSubscriptionCount).toBe(1);
    expect(stripeState.cancelCalls).toHaveLength(1);
    expect(stripeState.cancelCalls[0]?.params).toMatchObject({
      invoice_now: true,
      prorate: false,
    });

    const team = await db.query.teamTable.findFirst({ where: { id: teamId } });
    expect(team?.stripeSubscriptionId).toBeNull();
    expect(team?.subscriptionPlanId).toBe(DEFAULT_PLAN_ID);
  });

  test("leaves a team alone when the banned user is only a member", async () => {
    const ownerId = await seedUser();
    const memberId = await seedUser();
    const teamId = await seedTeam({ ownerId, subscriptionId: "sub_not_theirs" });
    await addMember({ teamId, userId: memberId, roleId: SYSTEM_ROLES_ENUM.MEMBER });

    const result = await createApplicationAccountBanAdministration().banUser({ userId: memberId, ...BAN_INPUT, actorUserId: null });

    expect(result.cancelledSubscriptionCount).toBe(0);
    expect(stripeState.cancelCalls).toHaveLength(0);

    const team = await db.query.teamTable.findFirst({ where: { id: teamId } });
    expect(team?.stripeSubscriptionId).toBe("sub_not_theirs");
  });

  test("other members keep their membership when their team's subscription is cancelled", async () => {
    const ownerId = await seedUser();
    const memberId = await seedUser();
    const teamId = await seedTeam({ ownerId, subscriptionId: "sub_shared" });
    await addMember({ teamId, userId: memberId, roleId: SYSTEM_ROLES_ENUM.MEMBER });

    await createApplicationAccountBanAdministration().banUser({ userId: ownerId, ...BAN_INPUT, actorUserId: null });

    const memberships = await db.query.teamMembershipTable.findMany({ where: { userId: memberId } });
    expect(memberships).toHaveLength(1);
    expect(Boolean(memberships[0]?.isActive)).toBe(true);

    const memberRow = await db.query.userTable.findFirst({ where: { id: memberId } });
    expect(memberRow?.bannedAt).toBeNull();
  });

  test("a Stripe failure still bans the user and enqueues the retry", async () => {
    const userId = await seedUser();
    stripeState.failNext.add("sub_flaky");
    await seedTeam({ ownerId: userId, subscriptionId: "sub_flaky" });

    const result = await createApplicationAccountBanAdministration().banUser({ userId, ...BAN_INPUT, actorUserId: null });

    const banned = await db.query.userTable.findFirst({ where: { id: userId } });
    expect(banned?.bannedAt).not.toBeNull();
    expect(result.cancelledSubscriptionCount).toBe(1);
    expect(enqueueRetryMock).toHaveBeenCalledWith(
      expect.objectContaining({ subscriptionId: "sub_flaky" }),
    );
  });

  test("a subscription neither Stripe nor the queue took is not counted as cancelled", async () => {
    const userId = await seedUser();
    stripeState.failNext.add("sub_lost");
    await seedTeam({ ownerId: userId, subscriptionId: "sub_lost" });
    enqueueRetryMock.mockRejectedValueOnce(new Error("Queue is unavailable"));

    const result = await createApplicationAccountBanAdministration().banUser({ userId, ...BAN_INPUT, actorUserId: null });

    expect(result.cancelledSubscriptionCount).toBe(0);
    expect(result.subscriptionCancellationFailedCount).toBe(1);

    // Nothing cancelled it, so the event must not record one and the notice must not claim one.
    const [event] = await createApplicationAccountBanAdministration().listUserBanEvents({ userId });
    expect(event?.cancelledSubscriptionCount).toBeNull();
  });

  test("one team's Stripe failure does not stop the other team or the rest of the ban", async () => {
    const userId = await seedUser();
    stripeState.failNext.add("sub_bad");
    await seedTeam({ ownerId: userId, subscriptionId: "sub_bad" });
    const goodTeamId = await seedTeam({ ownerId: userId, subscriptionId: "sub_good" });
    await seedApiKey({ userId });

    const result = await createApplicationAccountBanAdministration().banUser({ userId, ...BAN_INPUT, actorUserId: null });

    expect(result.revokedApiKeyCount).toBe(1);
    expect(stripeState.cancelCalls.map((call) => call.id).sort()).toEqual(["sub_bad", "sub_good"]);

    const good = await db.query.teamTable.findFirst({ where: { id: goodTeamId } });
    expect(good?.stripeSubscriptionId).toBeNull();
  });
});

describe("the ban notice", () => {
  test("accepts one notice carrying the external reason verbatim", async () => {
    const userId = await seedUser();

    await createApplicationAccountBanAdministration().banUser({
      userId,
      internalReason: "Card testing from 40+ accounts",
      externalReason: "Repeated chargebacks on this account.",
      sendEmail: true,
      actorUserId: null,
    });

    const emails = queuedEmails();
    expect(emails).toHaveLength(1);
    expect(emails[0]?.payload).toMatchObject({
      template: EMAIL_TEMPLATE_TYPES.BAN_NOTICE,
      data: { externalReason: "Repeated chargebacks on this account." },
    });
  });

  test("carries no internal reason: the key is absent, and the text appears nowhere", async () => {
    const userId = await seedUser();
    const internalReason = "ring-leader of the fraud cluster";

    await createApplicationAccountBanAdministration().banUser({ userId, internalReason, externalReason: undefined, sendEmail: true, actorUserId: null });

    const emails = queuedEmails();
    expect(emails).toHaveLength(1);
    const [email] = emails;
    const data = (email.payload as { data: Record<string, unknown> }).data;

    expect(Object.keys(data)).not.toContain("internalReason");
    expect(data.externalReason).toBeUndefined();
    expect(JSON.stringify(email)).not.toContain(internalReason);
  });

  test("queues nothing when staff ask for silence", async () => {
    const userId = await seedUser();

    await createApplicationAccountBanAdministration().banUser({ userId, ...BAN_INPUT, actorUserId: null });

    expect(queuedEmails()).toHaveLength(0);
  });

  test("queues nothing, and says so, when the account has no email address", async () => {
    const userId = await seedUser({ email: null });

    const result = await createApplicationAccountBanAdministration().banUser({
      userId,
      internalReason: "Card testing",
      externalReason: undefined,
      sendEmail: true,
      actorUserId: null,
    });

    expect(result.noticeOutcome).toBe("no-email-address");
    expect(queuedEmails()).toHaveLength(0);
  });

  test("re-banning an already banned account appends no event and sends nothing", async () => {
    const userId = await seedUser();
    await createApplicationAccountBanAdministration().banUser({ userId, ...BAN_INPUT, actorUserId: null });
    vi.clearAllMocks();

    const result = await createApplicationAccountBanAdministration().banUser({
      userId,
      internalReason: "Second attempt",
      externalReason: "You should not receive this.",
      sendEmail: true,
      actorUserId: null,
    });

    expect(result.alreadyBanned).toBe(true);
    expect(queuedEmails()).toHaveLength(0);
    expect(await createApplicationAccountBanAdministration().listUserBanEvents({ userId })).toHaveLength(1);
  });

  test("a rejected durable acceptance reports queue-failed and stamps no notice on the event", async () => {
    const userId = await seedUser();
    queueSendMock.mockImplementationOnce(() => {
      throw new Error("Queue is unavailable");
    });

    const result = await createApplicationAccountBanAdministration().banUser({
      userId,
      internalReason: "Card testing",
      externalReason: "Repeated chargebacks.",
      sendEmail: true,
      actorUserId: null,
    });

    expect(result.noticeOutcome).toBe("queue-failed");

    // The ban itself still landed; only the notice failed.
    const banned = await db.query.userTable.findFirst({ where: { id: userId } });
    expect(banned?.bannedAt).not.toBeNull();

    const [event] = await createApplicationAccountBanAdministration().listUserBanEvents({ userId });
    expect(event?.noticeQueuedAt).toBeNull();
  });

  test("renders in English with no link, and escapes an admin-typed reason", async () => {
    const rendered = await renderTransactionalEmail({
      to: "banned@example.com",
      template: EMAIL_TEMPLATE_TYPES.BAN_NOTICE,
      data: {
        username: "Sam",
        externalReason: '<script>alert("x")</script>',
        subscriptionCancelled: true,
      },
    });

    expect(rendered.html).toContain('<html lang="en">');
    expect(rendered.html).not.toContain("<a href");
    expect(rendered.html).not.toContain("<script>");
    expect(rendered.html).toContain("&lt;script&gt;");
    expect(rendered.text).toContain("subscription");
  });

  test("renders no reason block when the payload carries none", async () => {
    const rendered = await renderTransactionalEmail({
      to: "banned@example.com",
      template: EMAIL_TEMPLATE_TYPES.BAN_NOTICE,
      data: { username: "Sam", subscriptionCancelled: false },
    });

    expect(rendered.html).not.toContain("Reason:");
    expect(rendered.html).not.toContain("blockquote");
  });
});

describe("lifting a ban", () => {
  test("nulls the stamp, appends an event, and leaves the ban event byte-for-byte intact", async () => {
    const userId = await seedUser();
    const adminId = await seedUser({ role: ROLES_ENUM.ADMIN });
    await db.update(userTable).set({ lastName: "Staff" }).where(eq(userTable.id, adminId));
    await createApplicationAccountBanAdministration().banUser({
      userId,
      internalReason: "Card testing",
      externalReason: "Chargebacks.",
      sendEmail: true,
      actorUserId: adminId,
    });

    const [banEvent] = await createApplicationAccountBanAdministration().listUserBanEvents({ userId });
    expect(banEvent.actorUserId).toBe(adminId);
    expect(banEvent.actorName).toBe("Test Staff");

    await createApplicationAccountBanAdministration().unbanUser({
      userId,
      internalReason: "Appeal upheld",
      externalReason: undefined,
      sendEmail: false,
      actorUserId: "admin-2",
    });

    const user = await db.query.userTable.findFirst({ where: { id: userId } });
    expect(user?.bannedAt).toBeNull();

    const events = await createApplicationAccountBanAdministration().listUserBanEvents({ userId });
    expect(events.map((event) => event.action)).toEqual(["unban", "ban"]);
    // "admin-2" has no user row, so the name falls back to null and the UI shows the raw id.
    expect(events[0].actorName).toBeNull();
    expect(events[1]).toEqual(banEvent);
  });

  test("a ban -> unban -> ban cycle keeps all three rounds, first reason included", async () => {
    const userId = await seedUser();

    await createApplicationAccountBanAdministration().banUser({ userId, internalReason: "Round one", externalReason: undefined, sendEmail: false, actorUserId: null });
    await createApplicationAccountBanAdministration().unbanUser({ userId, internalReason: "Appeal", externalReason: undefined, sendEmail: false, actorUserId: null });
    await createApplicationAccountBanAdministration().banUser({ userId, internalReason: "Round two", externalReason: undefined, sendEmail: false, actorUserId: null });

    const events = await createApplicationAccountBanAdministration().listUserBanEvents({ userId });
    expect(events.map((event) => event.action)).toEqual(["ban", "unban", "ban"]);
    expect(events.map((event) => event.internalReason)).toContain("Round one");
  });

  test("unbanning an account that is not banned is a no-op", async () => {
    const userId = await seedUser();

    const result = await createApplicationAccountBanAdministration().unbanUser({
      userId,
      internalReason: "Nothing to lift",
      externalReason: undefined,
      sendEmail: true,
      actorUserId: null,
    });

    expect(result.wasNotBanned).toBe(true);
    expect(queuedEmails()).toHaveLength(0);
    expect(await createApplicationAccountBanAdministration().listUserBanEvents({ userId })).toHaveLength(0);
  });

  test("the notice carries the cancelled-subscription count the ban recorded", async () => {
    const userId = await seedUser();
    await seedTeam({ ownerId: userId, subscriptionId: "sub_owned" });

    await createApplicationAccountBanAdministration().banUser({ userId, ...BAN_INPUT, actorUserId: null });
    vi.clearAllMocks();

    const result = await createApplicationAccountBanAdministration().unbanUser({
      userId,
      internalReason: "Appeal upheld",
      externalReason: undefined,
      sendEmail: true,
      actorUserId: null,
    });

    expect(result.cancelledSubscriptionCount).toBe(1);
    const [email] = queuedEmails();
    expect(email?.payload).toMatchObject({
      template: EMAIL_TEMPLATE_TYPES.UNBAN_NOTICE,
      data: { cancelledSubscriptionCount: 1 },
    });
  });

  test("queues nothing when staff ask for silence", async () => {
    const userId = await seedUser();
    await createApplicationAccountBanAdministration().banUser({ userId, ...BAN_INPUT, actorUserId: null });
    vi.clearAllMocks();

    await createApplicationAccountBanAdministration().unbanUser({
      userId,
      internalReason: "Appeal upheld",
      externalReason: undefined,
      sendEmail: false,
      actorUserId: null,
    });

    expect(queuedEmails()).toHaveLength(0);
  });

  test("the unban notice names what did not come back", async () => {
    const rendered = await renderTransactionalEmail({
      to: "restored@example.com",
      template: EMAIL_TEMPLATE_TYPES.UNBAN_NOTICE,
      data: { username: "Sam", cancelledSubscriptionCount: 2 },
    });

    expect(rendered.html).toContain('<html lang="en">');
    expect(rendered.html).not.toContain("<a href");
    expect(rendered.text).toContain("API keys");
    expect(rendered.text).toContain("subscription");
  });
});

describe("re-banning, and two bans at once", () => {
  test("a second ban repairs the session delete the first one failed", async () => {
    const userId = await seedUser();
    const { session, cookie } = await createNativeSession(userId);
    sessionState.failDeletes = 1;

    const first = await createApplicationAccountBanAdministration().banUser({ userId, ...BAN_INPUT, actorUserId: null });

    expect(first.alreadyBanned).toBe(false);
    // Cleanup can fail after the durable ban; the surviving row needs a later repair.
    expect(await db.query.authSessionTable.findFirst({ where: { id: session.id } })).toBeDefined();

    const second = await createApplicationAccountBanAdministration().banUser({ userId, ...BAN_INPUT, actorUserId: null });

    expect(second.alreadyBanned).toBe(true);
    expect(await db.query.authSessionTable.findFirst({ where: { id: session.id } })).toBeUndefined();
    expect(await getCurrentSessionForCookie(cookie)).toBeNull();
    // Repaired, not recorded again: the history stays one ban.
    expect(await createApplicationAccountBanAdministration().listUserBanEvents({ userId })).toHaveLength(1);
  });

  test("a repeat ban revokes a key created after the first one", async () => {
    const userId = await seedUser();
    await createApplicationAccountBanAdministration().banUser({ userId, ...BAN_INPUT, actorUserId: null });

    const { secret } = await seedApiKey({ userId });
    const result = await createApplicationAccountBanAdministration().banUser({ userId, ...BAN_INPUT, actorUserId: null });

    expect(result.alreadyBanned).toBe(true);
    expect(result.revokedApiKeyCount).toBe(1);
    expect(await getApiKeyPrincipal({ secret: secret, identity: createApplicationSessionIdentityReader() })).toBeNull();
  });

  test("two concurrent bans write exactly one event and one stamp", async () => {
    const userId = await seedUser();

    const results = await Promise.all([
      createApplicationAccountBanAdministration().banUser({ userId, internalReason: "Race one", externalReason: undefined, sendEmail: true, actorUserId: null }),
      createApplicationAccountBanAdministration().banUser({ userId, internalReason: "Race two", externalReason: undefined, sendEmail: true, actorUserId: null }),
    ]);

    expect(results.filter((result) => !result.alreadyBanned)).toHaveLength(1);
    expect(await createApplicationAccountBanAdministration().listUserBanEvents({ userId })).toHaveLength(1);
    // Only the winner tells the account holder, so the loser cannot double the notice.
    expect(queuedEmails()).toHaveLength(1);

    const banned = await db.query.userTable.findFirst({ where: { id: userId } });
    expect(banned?.bannedAt).not.toBeNull();
    // The loser reports the stamp the winner wrote rather than one of its own.
    expect(results.every((result) => result.bannedAt instanceof Date)).toBe(true);
  });
});

describe("refusals", () => {
  test("banning an admin is refused; the account is untouched", async () => {
    const userId = await seedUser({ role: ROLES_ENUM.ADMIN });

    await expect(createApplicationAccountBanAdministration().banUser({ userId, ...BAN_INPUT, actorUserId: null })).rejects.toThrow();

    const user = await db.query.userTable.findFirst({ where: { id: userId } });
    expect(user?.bannedAt).toBeNull();
    expect(await db.query.userBanEventTable.findMany({ where: { userId } })).toHaveLength(0);
  });

  test("banning yourself is refused", async () => {
    const userId = await seedUser();

    await expect(createApplicationAccountBanAdministration().banUser({ userId, ...BAN_INPUT, actorUserId: userId })).rejects.toThrow();

    const user = await db.query.userTable.findFirst({ where: { id: userId } });
    expect(user?.bannedAt).toBeNull();
  });
});
