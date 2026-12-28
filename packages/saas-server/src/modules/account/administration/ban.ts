/** @aiPurpose Enforce suspension with durable-first transitions and independent cleanup failures. */
import "server-only";
import { ROLES_ENUM } from "@xsaas/saas-server/modules/identity/policy/roles.ts";
import { ActionError } from "@xsaas/saas-server/contracts/action-error.ts";
import { isBanned } from "../ban";
import { mapInBatches } from "@xsaas/saas-server/runtime/utils/async/map-in-batches.ts";
import type { BanUserSchema, UnbanUserSchema } from "@xsaas/saas-server/modules/identity/schemas/admin-users.schema.ts";
import type { AccountBanAdministration, UserBanImpact, BanNoticeOutcome, BanCleanupCounts, BanUserResult, UnbanUserResult } from "./contracts";
import type { AccountBanDependencies } from "./ports";

/** Cancelling is a Stripe round trip per team, so owned teams are cancelled a few at a time. */
const TEAM_CANCEL_BATCH_SIZE = 3;

/** What the notice greets them as. Falls back rather than greeting nobody. */
function displayNameFor(user: { firstName: string | null; email: string | null }): string {
  return user.firstName || user.email || "there";
}

function logBanCleanupFailure(step: string) {
  return (error: unknown) => {
    console.error(`Ban cleanup failed: ${step}`, error);
  };
}

/** @aiPurpose Bind trusted ban policy to explicit I/O and cross-domain effects. @aiUsage Entry points authorize staff; repeat bans repair cleanup without another event or notice. */
export function createAccountBanAdministration({ repo, keys, oauth, billing, sessions, mailer, now }: AccountBanDependencies): AccountBanAdministration {
  return { getUserBanImpact, listUserBanEvents: (input) => repo.listUserBanEvents(input), banUser, unbanUser };
  /**
   * Everything the ban form must state before staff confirm. Reads D1, KV, and Stripe, so callers
   * put it behind its own Suspense boundary.
   */
  async function getUserBanImpact({ userId }: { userId: string }): Promise<UserBanImpact> {

    const user = await repo.findUser({ userId });

    if (!user) {
      throw new ActionError("NOT_FOUND", "User not found");
    }

    // Independent reads over four stores; none of them guards another.
    const [apiKeys, connectedApps, invitations, teams] = await Promise.all([
      repo.listApiKeyIds({ userId }),
      oauth.listConnectedAppsForUser({ userId }),
      repo.listPendingInvitations({ userId }),
      repo.readOwnedAndMemberTeams({ userId }),
    ]);

    const ownedTeams = await mapInBatches({
      items: teams.ownedTeamIds,
      batchSize: TEAM_CANCEL_BATCH_SIZE,
      fn: (teamId) => billing.getTeamBillingRisk({ teamId }),
    });

    return {
      userId: user.id,
      email: user.email,
      isAdmin: user.role === ROLES_ENUM.ADMIN,
      isBanned: isBanned(user),
      apiKeyCount: apiKeys.length,
      connectedAppCount: connectedApps.length,
      pendingInvitationCount: invitations.length,
      ownedTeams,
      memberOnlyTeams: teams.memberOnlyTeams,
    };
  }

  // ApiKeyMaintenance clears legacy snapshots before the principal purge, which can no longer
  // discover hashes for deleted rows. The later purge still covers remaining credentials.
  async function revokeAllApiKeysForUser(userId: string): Promise<number> {
    // A ban takes every row the user holds — expired and already-revoked leftovers included, because
    // a revoked row is a failed delete rather than history. `getUserBanImpact` counts the same set.
    const selectedKeys = await repo.listApiKeyIds({ userId });

    return keys.deleteApiKeysByIds({ ids: selectedKeys.map((key) => key.id) });
  }

  async function revokeAllGrantsForUser(userId: string): Promise<number> {
    return oauth.revokeAllOAuthGrantsForUser({ userId });
  }

  /** Per team: cancelled (now or by the queued retry), nothing to cancel, or neither took it. */
  type TeamCancellationOutcome = "cancelled" | "nothing-to-cancel" | "failed";

  interface TeamCancellationCounts {
    cancelledCount: number;
    failedCount: number;
  }

  /**
   * Cancel the subscription of every team the user owns, one `.catch` each.
   *
   * A Stripe failure never blocks the ban: it enqueues the retry job instead. One team failing must
   * not stop the others, and must not stop the cache purge that follows.
   *
   * When the retry enqueue rejects too, nothing will ever cancel that subscription, so it is counted
   * as failed rather than cancelled — the caller must not tell the user their billing stopped.
   */
  async function cancelOwnedTeamSubscriptions({
    ownedTeamIds,
    reason,
  }: {
    ownedTeamIds: string[];
    reason: string;
  }): Promise<TeamCancellationCounts> {
    const outcomes = await mapInBatches({
      items: ownedTeamIds,
      batchSize: TEAM_CANCEL_BATCH_SIZE,
      fn: async (teamId): Promise<TeamCancellationOutcome> => {
        const subscriptionId = await repo.readSubscriptionId({ teamId });
        if (!subscriptionId) {
          return "nothing-to-cancel";
        }

        return billing.cancelTeamSubscriptionAsAdmin({ teamId, subscriptionId, reason })
          .then((result): TeamCancellationOutcome => (
            result.cancelled ? "cancelled" : "nothing-to-cancel"
          ))
          .catch(async (error: unknown): Promise<TeamCancellationOutcome> => {
            logBanCleanupFailure(`Stripe cancellation for team ${teamId}`)(error);

            return billing.enqueueBillingCancelSubscription({ teamId, subscriptionId })
              // Counted as cancelled: the retry will land, and the user must be told their
              // subscription is gone rather than left to discover it.
              .then((): TeamCancellationOutcome => "cancelled")
              .catch((enqueueError: unknown): TeamCancellationOutcome => {
                logBanCleanupFailure(
                  `cancellation retry enqueue for team ${teamId}; subscription ${subscriptionId} ` +
                    "is still live and needs a manual cancellation",
                )(enqueueError);

                return "failed";
              });
          });
      },
    });

    return {
      cancelledCount: outcomes.filter((outcome) => outcome === "cancelled").length,
      failedCount: outcomes.filter((outcome) => outcome === "failed").length,
    };
  }

  /**
   * The one write-back to the event row: `noticeQueuedAt` together with `externalReason` IS the
   * record of what was delivered, and only an outcome of `queued` may stamp it.
   */
  async function finalizeBanEvent({
    eventId,
    noticeOutcome,
    cancelledSubscriptionCount = 0,
  }: {
    eventId: string | undefined;
    noticeOutcome: BanNoticeOutcome;
    cancelledSubscriptionCount?: number;
  }): Promise<void> {
    if (!eventId) {
      return;
    }

    const facts: { noticeQueuedAt?: Date; cancelledSubscriptionCount?: number } = {};

    if (noticeOutcome === "queued") {
      facts.noticeQueuedAt = now();
    }

    if (cancelledSubscriptionCount > 0) {
      facts.cancelledSubscriptionCount = cancelledSubscriptionCount;
    }

    if (Object.keys(facts).length === 0) {
      return;
    }

    await repo.finalizeEvent({ eventId, facts }).catch(logBanCleanupFailure("ban event finalize"));
  }

  /**
   * The notice half both actions share: the two "no notice" outcomes, and the rule that a notice is
   * only ever QUEUED. It never blocks, and its failure is logged rather than thrown — the ban or
   * unban has already landed by the time this runs, so a mail problem must not report it as failed.
   *
   * The payload itself is built by the caller. That is deliberate: the two payload shapes differ,
   * and neither has a field for the staff-only internal reason.
   */
  async function queueNotice({
    sendEmail,
    email,
    step,
    send,
  }: {
    sendEmail: boolean;
    email: string | null;
    /** Named in the log line when the queue write fails. */
    step: string;
    send: (recipient: string) => Promise<void>;
  }): Promise<BanNoticeOutcome> {
    if (!sendEmail) {
      return "not-requested";
    }

    if (!email) {
      return "no-email-address";
    }

    // The outcome follows the promise. A rejected queue write means no notice exists, so it must
    // never be reported — or stamped on the event row — as queued.
    return send(email)
      .then((): BanNoticeOutcome => "queued")
      .catch((error: unknown): BanNoticeOutcome => {
        logBanCleanupFailure(step)(error);

        return "queue-failed";
      });
  }

  /**
   * Steps 2-7 of the ban: everything that takes access away. Idempotent by construction — every step
   * either finds nothing left to do or does it again harmlessly — so it runs on EVERY ban call,
   * including one against an account that is already banned. That repeat pass is the only repair a
   * partly failed ban ever gets, because each step only logs its own failure.
   */
  async function enforceBanCleanup({
    userId,
    internalReason,
  }: {
    userId: string;
    internalReason: string;
  }): Promise<BanCleanupCounts> {
    const { ownedTeamIds } = await repo.readOwnedAndMemberTeams({ userId });

    // Steps 2-5. Independent stores, each with its own `.catch` so one failure cannot skip another.
    const [revokedApiKeyCount, revokedGrantCount, revokedInvitationCount, cancellation] =
      await Promise.all([
        revokeAllApiKeysForUser(userId).catch((error: unknown) => {
          logBanCleanupFailure("API keys")(error);
          return 0;
        }),
        revokeAllGrantsForUser(userId).catch((error: unknown) => {
          logBanCleanupFailure("OAuth grants")(error);
          return 0;
        }),
        repo.revokeSentInvitations({ userId }).catch((error: unknown) => {
          logBanCleanupFailure("sent invitations")(error);
          return 0;
        }),
        cancelOwnedTeamSubscriptions({
          ownedTeamIds,
          // Reaches Stripe as `cancellation_details.comment`, so it joins the billing record.
          reason: `Banned by staff: ${internalReason}`,
        }).catch((error: unknown): TeamCancellationCounts => {
          logBanCleanupFailure("owned team subscriptions")(error);
          return { cancelledCount: 0, failedCount: ownedTeamIds.length };
        }),
      ]);

    // Step 6, then step 7. The purge must follow the revocations above, never precede them.
    await sessions.deleteAll({ userId }).catch(logBanCleanupFailure("D1 sessions"));
    await sessions.purgePrincipalCaches({ userId }).catch(logBanCleanupFailure("principal caches"));

    return {
      revokedApiKeyCount,
      revokedGrantCount,
      revokedInvitationCount,
      cancelledSubscriptionCount: cancellation.cancelledCount,
      subscriptionCancellationFailedCount: cancellation.failedCount,
    };
  }

  /**
   * The stamp on a row this call did not flip. Re-read rather than reused from the row loaded
   * earlier, because a concurrent ban may have written it since; the fallback covers a deleted row.
   */
  async function readBanStamp({
    userId,
    fallback,
  }: {
    userId: string;
    fallback: Date;
  }): Promise<Date> {
    return (await repo.readBanStamp({ userId })) ?? fallback;
  }

  /**
   * Ban one account.
   *
   * The order is the part that is wrong-by-default rather than wrong-by-typo:
   *
   * 1. Write `user.bannedAt`, guarded on it still being null, and append the `ban` event. D1 has no
   *    transactions, so this is durable before anything else runs and no cleanup failure may stop
   *    the steps after it. The guard makes the flip the one thing that decides the transition: a
   *    concurrent second call writes no row, so it writes no second event and sends no second notice.
   * 2-7. `enforceBanCleanup`: revoke keys, revoke grants, revoke sent invitations, cancel owned
   *    subscriptions, delete every D1 browser session, purge the principal caches. See that function for the
   *    order and why it is that order.
   * 8. Queue the notice, last and only ever queued, so it can never fail the ban and can never
   *    announce a ban that did not land.
   *
   * Re-banning an account that is already banned repeats steps 2-7 and nothing else. Every cleanup
   * step only logs its own failure, so the repeat pass is how a half-finished ban gets repaired:
   * a browser session left by a failed D1 deletion, or keys a D1 failure left live. It writes no second event
   * row and sends no second notice to somebody already told, and reports `alreadyBanned: true` with
   * the counts the repeat pass actually did.
   *
   * API Key admission uses the primary-D1 resolver in `src/utils/kv-api-key.ts`.
   * OAuth/session propagation remains with their platform resolvers and cache TTLs.
   */
  async function banUser({
    userId,
    internalReason,
    externalReason,
    sendEmail,
    actorUserId,
  }: Omit<BanUserSchema, "alsoBlockEmail"> & { actorUserId: string | null }): Promise<BanUserResult> {

    const user = await repo.findUser({ userId });

    if (!user) {
      throw new ActionError("NOT_FOUND", "User not found");
    }

    // One invariant kept simple: a banned account is never an admin account. Staff demote first,
    // through `setUserRole`, which already revokes internal keys and grants.
    if (user.role === ROLES_ENUM.ADMIN) {
      throw new ActionError(
        "PRECONDITION_FAILED",
        "This account is an admin. Change its role to `user` before banning it.",
      );
    }

    if (actorUserId && actorUserId === userId) {
      throw new ActionError("PRECONDITION_FAILED", "You cannot ban your own account.");
    }

    const bannedAt = now();

    // Step 1. The authoritative fact, guarded so only one call can flip it. A caller that writes no
    // row — an account already banned, or the loser of two concurrent bans — takes the repeat path:
    // it still enforces, but it appends no event and sends no notice.
    const flipped = await repo.flipBan({ userId, bannedAt });

    const isFirstTransition = Boolean(flipped);

    // The event row is created here rather than once every fact is known: the record of a ban must
    // exist before the work that can fail, so step 8 and the cancellation count write back to it.
    const event = isFirstTransition ? await repo.appendEvent({ userId, action: "ban", internalReason,
      externalReason: sendEmail ? externalReason ?? null : null, actorUserId }) : undefined;

    // Steps 2-7, on every call. On a repeat this is the retry a failed step never otherwise gets.
    const counts = await enforceBanCleanup({ userId, internalReason });

    // Step 8. Only the call that flipped the row tells the account holder anything.
    const noticeOutcome = isFirstTransition
      ? await queueNotice({
        sendEmail,
        email: user.email,
        step: "ban notice email",
        send: (recipient) => mailer.sendBanNoticeEmail({
          operation: noticeOperation({ event, userId, kind: "user-ban" }),
          email: recipient,
          username: displayNameFor(user),
          externalReason,
          subscriptionCancelled: counts.cancelledSubscriptionCount > 0,
        }),
      })
      : "not-requested";

    await finalizeBanEvent({
      eventId: event?.id,
      noticeOutcome,
      cancelledSubscriptionCount: counts.cancelledSubscriptionCount,
    });

    return {
      userId,
      email: user.email,
      bannedAt: isFirstTransition ? bannedAt : await readBanStamp({ userId, fallback: bannedAt }),
      alreadyBanned: !isFirstTransition,
      ...counts,
      noticeOutcome,
    };
  }

  /**
   * Lift a ban.
   *
   * Nothing is cleared and nothing is overwritten. The ban event keeps its reason, its actor, and
   * its notice facts forever, so a ban -> unban -> ban cycle keeps every round.
   *
   * Unban restores access. It does not restore anything that was revoked or cancelled: the API keys
   * and OAuth grants stay revoked, the sent invitations stay revoked, and the subscription is gone
   * — the owner subscribes again by hand. That list is what the notice has to carry.
   */
  async function unbanUser({
    userId,
    internalReason,
    externalReason,
    sendEmail,
    actorUserId,
  }: UnbanUserSchema & { actorUserId: string | null }): Promise<UnbanUserResult> {

    const user = await repo.findUser({ userId });

    if (!user) {
      throw new ActionError("NOT_FOUND", "User not found");
    }

    if (!isBanned(user)) {
      return {
        userId,
        wasNotBanned: true,
        cancelledSubscriptionCount: 0,
        noticeOutcome: "not-requested",
      };
    }

    // Read BEFORE anything is written: the unban notice needs it to tell the truth about billing,
    // and it lives on the ban event rather than on the user row.
    const cancelledSubscriptionCount = await repo.readLatestCancellationCount({ userId });

    // That single write ends the ban, guarded the way the ban's own write is: the call that clears
    // the stamp owns the event and the notice, so a concurrent second unban adds neither.
    const lifted = await repo.liftBan({ userId });

    if (!lifted) {
      return {
        userId,
        wasNotBanned: true,
        cancelledSubscriptionCount: 0,
        noticeOutcome: "not-requested",
      };
    }

    const event = await repo.appendEvent({ userId, action: "unban", internalReason,
      externalReason: sendEmail ? externalReason ?? null : null, actorUserId });

    // Rebuild rather than delete: the ban deleted every session, so this only repairs a stale
    // snapshot left by a direct database ban, and drops the bearer caches on the way through.
    await sessions.refresh({ userId }).catch(logBanCleanupFailure("session refresh"));

    const noticeOutcome = await queueNotice({
      sendEmail,
      email: user.email,
      step: "unban notice email",
      send: (recipient) => mailer.sendUnbanNoticeEmail({
        operation: noticeOperation({ event, userId, kind: "user-unban" }),
        email: recipient,
        username: displayNameFor(user),
        externalReason,
        cancelledSubscriptionCount,
      }),
    });

    await finalizeBanEvent({ eventId: event?.id, noticeOutcome });

    return { userId, wasNotBanned: false, cancelledSubscriptionCount, noticeOutcome };
  }

  function noticeOperation({ event, userId, kind }: {
    event: { id: string; createdAt: Date } | undefined; userId: string; kind: "user-ban" | "user-unban";
  }) {
    if (!event) {
      throw new ActionError("EMAIL_STORAGE_UNAVAILABLE", { key: "Server.mailOutbound.unavailable" });
    }
    return { source: { kind, id: userId }, requestKey: event.id, requestedAt: event.createdAt.toISOString() };
  }
}
