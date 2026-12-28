/** @aiPurpose Define session bootstrap suppression and mandatory passive revocation checks. */
type SessionFetchReason =
  | "focus"
  | "initial"
  | "manual"
  | "mutation"
  | "workspace"
  | "visibility";

export interface FetchSessionOptions {
  reason?: SessionFetchReason;
}

interface SessionFetchReasonPolicy {
  passive: boolean;
  showLoading: boolean;
  refreshOnBoundaryChange: boolean;
}

export const SESSION_FETCH_REASON_POLICIES = {
  focus: {
    passive: true,
    showLoading: false,
    refreshOnBoundaryChange: true,
  },
  initial: {
    passive: false,
    showLoading: true,
    refreshOnBoundaryChange: false,
  },
  manual: {
    passive: false,
    showLoading: true,
    refreshOnBoundaryChange: false,
  },
  mutation: {
    passive: false,
    showLoading: true,
    refreshOnBoundaryChange: false,
  },
  workspace: {
    passive: false,
    showLoading: true,
    refreshOnBoundaryChange: false,
  },
  visibility: {
    passive: true,
    showLoading: false,
    refreshOnBoundaryChange: true,
  },
} satisfies Record<SessionFetchReason, SessionFetchReasonPolicy>;

export function getSessionFetchPolicy(reason: SessionFetchReason) {
  return SESSION_FETCH_REASON_POLICIES[reason];
}

export function shouldFetchSession({
  hasHydratedSessionFromServer,
  hasLoadedSession,
  hasSessionCookie,
  lastFetched,
  reason,
}: {
  hasHydratedSessionFromServer: boolean;
  hasLoadedSession: boolean;
  hasSessionCookie: boolean;
  lastFetched: Date | null;
  reason: SessionFetchReason;
}) {
  const policy = getSessionFetchPolicy(reason);

  if (
    !hasHydratedSessionFromServer
    && !hasLoadedSession
    && !hasSessionCookie
    && (reason === "initial" || policy.passive)
  ) {
    return false;
  }

  if (reason === "initial" && (hasHydratedSessionFromServer || lastFetched)) {
    return false;
  }

  return true;
}
