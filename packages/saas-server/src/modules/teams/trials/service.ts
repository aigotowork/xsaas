/** @aiPurpose Complete and recover stable trial reservations without acquiring billing or storage providers. */
import "server-only";
import { ActionError } from "@xsaas/saas-server/contracts/action-error.ts";
import { trialSetupMetadataSchema } from "@xsaas/saas-server/modules/billing/schemas/billing.schema.ts";
import { TRIAL_SETUP_PENDING_REASON } from "@xsaas/saas-server/modules/billing/payment-return.ts";
import type { CompleteTrialSubscriptionInput, TeamTrialDependencies, TeamTrialService, TrialBilling, TrialSubscription } from "./contracts";
import type { TrialAttempt, TrialReservation } from "./model/index";

const STALE_RESERVATION_AGE_MS = 30 * 60 * 1000;
const RECOVERY_RETRY_INTERVAL_MS = 30 * 60 * 1000;
const RECOVERY_SWEEP_LIMIT = 20;

/** @aiPurpose Construct the trial lifecycle over explicit native collaborators. @aiUsage Retain unknown results for replay; supply the original provider receipt subtype for reconciliation. */
export function createTeamTrialService<Subscription extends TrialSubscription>({ repo, billing, now: clock }: TeamTrialDependencies<Subscription>): TeamTrialService {
  return { completeTrialSubscription, settleStaleTrialReservations };

  function stripeErrorName(error: unknown): string {
    return error instanceof Error ? error.name : "UnknownError";
  }

  // Card-first trial flow, step 2 (service): the full attempt lifecycle behind
  // completeTrialAction. Transitions: pending (reservation acquired) → created (subscription
  // exists) → finalized (team+user stamped, reservation released) / definitely-failed
  // (reservation released, error rethrown) / ambiguous (reservation retained for recovery).
  async function completeTrialSubscription(params: CompleteTrialSubscriptionInput): Promise<void> {
    const { teamId, userId, actingUserEmail, setupIntentId } = params;
    const stripe = billing;
    const recordedSubscriptionId = await repo.getRecordedSubscription(teamId);
    if (recordedSubscriptionId) {
      await billing.settleRecordedSubscription({ teamId, recordedSubscriptionId });
    }

    const customerId = await billing.ensureCustomer({ teamId, actingUserEmail });

    const setupIntent = await billing.retrieveSetupIntent(setupIntentId);
    const setupCustomerId = setupIntent.customerId;
    const paymentMethodId = setupIntent.paymentMethodId;

    // The SetupIntent id arrives from the client: only one that succeeded for THIS team's
    // customer may start the trial.
    if (setupCustomerId !== customerId) {
      throw new ActionError("PRECONDITION_FAILED", { key: "Client.Dashboard.Billing.errorTrialUnavailable" });
    }
    // A distinct reason, so the client retries only while the bank still verifies the card.
    if (setupIntent.status === "processing") {
      throw new ActionError("PRECONDITION_FAILED", { key: TRIAL_SETUP_PENDING_REASON });
    }
    if (setupIntent.status !== "succeeded" || !paymentMethodId) {
      throw new ActionError("PRECONDITION_FAILED", { key: "Client.Dashboard.Billing.errorTrialUnavailable" });
    }

    // The plan and interval come only from the metadata startTrialSetupAction stamped, so the
    // client cannot pick a different plan than the one it set up.
    const setupMetadata = trialSetupMetadataSchema.safeParse(setupIntent.metadata ?? {});
    if (!setupMetadata.success || setupMetadata.data.teamId !== teamId) {
      throw new ActionError("PRECONDITION_FAILED", { key: "Client.Dashboard.Billing.errorTrialUnavailable" });
    }
    const { planId, interval } = setupMetadata.data;

    const { trialDays, priceId } = billing.getPlanTerms({ planId, interval });
    if (trialDays <= 0) {
      throw new ActionError("PRECONDITION_FAILED", { key: "Client.Dashboard.Billing.errorTrialUnavailable" });
    }

    // Acquire a fresh atomic reservation or resume the exact persisted attempt. Bound inputs
    // keep the idempotency key safe to reuse after an ambiguous response; a different checkout
    // stays blocked by the user/team unique indexes.
    const trialAttempt = await repo.acquireTrialAttempt({
      teamId,
      userId,
      setupIntentId,
      planId,
      interval,
      customerId,
      paymentMethodId,
      priceId,
      trialDays,
    });
    if (!trialAttempt) {
      throw new ActionError("PRECONDITION_FAILED", { key: "Client.Dashboard.Billing.errorTrialUnavailable" });
    }

    const subscription = await createTrialAttemptSubscription({ trialAttempt, teamId, userId });

    // Persist the created subscription id before claiming/reconciling so a crash in the
    // remaining steps is recoverable by retrieval rather than a blind re-create.
    await repo.recordReservationSubscription({ teamId, userId, stripeSubscriptionId: subscription.id });

    const claimedSlot = await billing.claimTeamSubscription({ teamId, subscriptionId: subscription.id });
    if (!claimedSlot) {
      await discardLosingTrial({ stripe, teamId, userId, subscription });
      throw new ActionError("CONFLICT", { key: "Client.Dashboard.Billing.errorStartCheckout" });
    }

    // Reconciling the trialing snapshot stamps the team; stamp the acting user too, then
    // release the reservation — its user+team gate is now enforced by the trialUsedAt stamps.
    await billing.reconcileSubscription({ subscription });
    await billing.markUserTrialUsed(userId);
    await repo.releaseTrialReservation({ teamId, userId });
  }

  async function createTrialAttemptSubscription({ trialAttempt, teamId, userId }: {
    trialAttempt: TrialAttempt; teamId: string; userId: string;
  }): Promise<Subscription> {
    try {
      return await billing.createSubscription(trialAttempt);
    } catch (stripeError) {
      // Release ONLY when Stripe definitely created nothing (a rejected request), so the user
      // can retry. On an ambiguous failure keep the reservation — a second trial must stay
      // blocked — and stamp the attempt so the recovery sweep can later settle it against
      // Stripe using the same reservation-derived idempotency key.
      if (billing.isDefiniteFailure(stripeError)) {
        await repo.releaseTrialReservation({ teamId, userId });
      } else {
        await repo.markReservationRecoveryAttempt({ id: trialAttempt.id, lastError: stripeErrorName(stripeError) });
      }
      // The same payment method fails the same way on every retry, so refuse with a
      // non-retryable code and a reason the customer can act on.
      if (billing.isPaymentMethodRejection(stripeError)) {
        console.error("completeTrialSubscription: Stripe rejected the payment method", stripeError);
        throw new ActionError("PRECONDITION_FAILED", { key: "Client.Dashboard.Billing.errorTrialPaymentMethodUnsupported" });
      }
      throw stripeError;
    }
  }

  // Lost a concurrent subscribe race: discard our trial and let the winner stand. Keep the
  // reservation unless Stripe confirms cancellation (an ambiguous failure may leave a live
  // trial behind); record the uncanceled subscription so the recovery sweep can clean it up.
  async function discardLosingTrial({
    stripe,
    teamId,
    userId,
    subscription,
  }: {
    stripe: TrialBilling<Subscription>;
    teamId: string;
    userId: string;
    subscription: Subscription;
  }): Promise<void> {
    // The recovery sweep can pass a trial that Stripe already ended; a second cancel fails.
    const cancellation = hasEnded(subscription)
      ? subscription
      : await stripe.cancelSubscription(subscription.id);
    await billing.reconcileSubscription({ subscription: cancellation });

    if (!hasEnded(cancellation)) {
      await repo.recordOrphanedSubscription({ teamId, userId, orphanedSubscriptionId: subscription.id });
      throw new Error(`Stripe did not confirm cancellation for trial ${subscription.id}`);
    }

    await repo.releaseTrialReservation({ teamId, userId });
  }

  // Recovery sweep for reservations left behind by a crash or ambiguous Stripe failure.
  // Settles each against Stripe FIRST (never a bare TTL delete, which would reopen user-level
  // trial farming), then finalizes or releases. Returns the number settled.
  async function settleStaleTrialReservations({
    now = clock(),
    limit = RECOVERY_SWEEP_LIMIT,
  }: {
    now?: Date;
    limit?: number;
  } = {}): Promise<number> {
    const client = billing;
    const stale = await repo.findStaleTrialReservations({
      createdBefore: new Date(now.getTime() - STALE_RESERVATION_AGE_MS),
      recoveredBefore: new Date(now.getTime() - RECOVERY_RETRY_INTERVAL_MS),
      limit,
    });

    let settledCount = 0;
    for (const reservation of stale) {
      try {
        await settleReservation({ stripe: client, reservation });
        settledCount += 1;
      } catch (error) {
        console.error("settleStaleTrialReservations: reservation settle failed", {
          reservationId: reservation.id,
          error,
        });
        // Retain, but stamp the attempt so an ambiguous row is not re-driven next tick.
        await repo.markReservationRecoveryAttempt({
          id: reservation.id,
          lastError: stripeErrorName(error),
          now,
        }).catch((stampError: unknown) => {
          console.error("settleStaleTrialReservations: recovery attempt stamp failed", {
            reservationId: reservation.id,
            error: stampError,
          });
        });
      }
    }

    return settledCount;
  }

  function hasEnded(subscription: Subscription): boolean {
    return billing.hasEnded(subscription);
  }

  async function retrieveSubscriptionOrNull(
    { stripe, subscriptionId }: { stripe: TrialBilling<Subscription>; subscriptionId: string },
  ): Promise<Subscription | null> {
    return stripe
      .retrieveSubscription(subscriptionId)
      .catch((error: unknown) => {
        if (billing.isMissing(error)) {
          return null;
        }
        throw error;
      });
  }

  async function cancelOrphanIfPresent(
    { stripe, subscriptionId }: { stripe: TrialBilling<Subscription>; subscriptionId: string },
  ): Promise<void> {
    await stripe
      .cancelSubscription(subscriptionId)
      .catch((error: unknown) => {
        // Already gone or auto-expired — nothing to clean up.
        if (billing.isMissing(error)) {
          return;
        }
        console.error("settleStaleTrialReservations: orphan cancel failed", { subscriptionId, error });
      });
  }

  async function settleReservation({
    stripe,
    reservation,
  }: {
    stripe: TrialBilling<Subscription>;
    reservation: TrialReservation;
  }): Promise<void> {
    const owner = { teamId: reservation.teamId, userId: reservation.userId };

    // Clean up a known race-loser orphan first (best-effort).
    if (reservation.orphanedSubscriptionId) {
      await cancelOrphanIfPresent({ stripe, subscriptionId: reservation.orphanedSubscriptionId });
    }

    // Case 1: a subscription id was recorded — settle against the real subscription.
    if (reservation.stripeSubscriptionId) {
      const subscription = await retrieveSubscriptionOrNull({ stripe, subscriptionId: reservation.stripeSubscriptionId });
      if (!subscription) {
        // Stripe has no such subscription (never persisted / deleted): safe to release.
        await repo.releaseTrialReservation(owner);
        return;
      }
      await finalizeOrRelease({ stripe, owner, subscription });
      return;
    }

    // Case 2: no recorded subscription — re-drive creation with the SAME idempotency key. This
    // returns the subscription Stripe already created (ambiguous failure) or creates it now
    // (crash before creation). Either way we observe the real outcome.
    let subscription: Subscription;
    try {
      subscription = await stripe.createSubscription({
        id: reservation.id,
        teamId: reservation.teamId,
        customerId: reservation.customerId,
        priceId: reservation.priceId,
        paymentMethodId: reservation.paymentMethodId,
        trialDays: reservation.trialDays,
      });
    } catch (error) {
      if (billing.isDefiniteFailure(error)) {
        // Stripe rejected outright — nothing was created — so release for a fresh attempt.
        await repo.releaseTrialReservation(owner);
        return;
      }
      // Still ambiguous: rethrow so the caller stamps the attempt and retries next sweep.
      throw error;
    }

    await repo.recordReservationSubscription({ ...owner, stripeSubscriptionId: subscription.id });
    await finalizeOrRelease({ stripe, owner, subscription });
  }

  // Stamp the user (the team is stamped by reconcile) and release only when the subscription
  // actually consumed the trial; otherwise release without stamping so the user may retry.
  async function finalizeOrRelease({
    stripe,
    owner,
    subscription,
  }: {
    stripe: TrialBilling<Subscription>;
    owner: { teamId: string; userId: string };
    subscription: Subscription;
  }): Promise<void> {
    // A trial that lost the team's slot stays live, and Stripe charges it at trial end.
    // Cancel it like a race loser, and do not stamp the user: the trial gave no access.
    const claimedSlot = await billing.claimTeamSubscription({ teamId: owner.teamId, subscriptionId: subscription.id });
    if (!claimedSlot) {
      await discardLosingTrial({ stripe, ...owner, subscription });
      return;
    }

    await billing.reconcileSubscription({ subscription });

    const consumedTrial = billing.consumedTrial(subscription);

    if (consumedTrial) {
      await billing.markUserTrialUsed(owner.userId);
    }
    await repo.releaseTrialReservation(owner);
  }
}
