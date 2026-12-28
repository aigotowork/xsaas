/** @aiPurpose Match only the stable checkout identity when resuming persisted provider inputs. */
import type { TrialAttemptParams } from "./contracts";

export function matchesTrialAttempt({ attempt, params }: {
  attempt: TrialAttemptParams;
  params: TrialAttemptParams;
}): boolean {
  return attempt.userId === params.userId && attempt.teamId === params.teamId
    && attempt.setupIntentId === params.setupIntentId && attempt.planId === params.planId
    && attempt.interval === params.interval;
}
