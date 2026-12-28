"use client";

/** @aiPurpose Coalesce tab session reads and reject results invalidated by newer identity or workspace state. */
import { useCallback } from "react";
import { useRouter } from "@xsaas/saas-client/runtime/navigation.tsx";

import { AUTH_SESSION_PRESENT_COOKIE_NAME } from "@xsaas/app/config/constants.ts";
import { useSessionStore } from "@xsaas/saas-client/runtime/state/session.ts";
import type { SessionValidationResult } from "@xsaas/saas-server/contracts/types.ts";
import {
  type FetchSessionOptions,
  getSessionFetchPolicy,
  shouldFetchSession,
} from "@xsaas/saas-client/runtime/session-fetch-policy.ts";

let sessionRead: PendingSessionRead | null = null;

/** @aiPurpose Refresh the shared session projection. @aiUsage Workspace bootstrap ignores the optional hint; compatible reads coalesce before suppression, while manual and mutation reads supersede older work. */
export function useFetchSession() {
  const router = useRouter();

  return useCallback(async ({ reason = "manual" }: FetchSessionOptions = {}) => {
    const currentState = useSessionStore.getState();
    if (currentState.sessionExit === "sign-out") {
      return;
    }
    const policy = getSessionFetchPolicy(reason);
    const hasSessionCookie = hasAuthSessionPresentCookie();

    const shouldRead = shouldFetchSession({
      hasHydratedSessionFromServer: currentState.hasHydratedSessionFromServer,
      hasLoadedSession: currentState.session !== null,
      hasSessionCookie,
      lastFetched: currentState.lastFetched,
      reason,
    });

    if (sessionRead) {
      const reusable = reusePendingSessionRead({ pending: sessionRead, currentState, reason, shouldRead, policy });
      if (reusable) {
        return reusable.promise;
      }
      sessionRead.controller.abort();
    }

    if (!shouldRead) {
      if (reason === "initial" && !currentState.lastFetched && !currentState.hasHydratedSessionFromServer && !hasSessionCookie && !currentState.session) {
        currentState.setSession(null);
      }
      return;
    }

    if (policy.showLoading) {
      currentState.refetchSession();
    }

    const pending: PendingSessionRead = {
      controller: new AbortController(),
      revision: currentState.sessionRevision,
      refreshOnBoundaryChange: policy.refreshOnBoundaryChange,
      passive: policy.passive,
      promise: Promise.resolve(),
    };
    sessionRead = pending;
    const unsubscribe = useSessionStore.subscribe((state) => {
      if (state.sessionRevision !== pending.revision) {
        pending.controller.abort();
      }
    });

    pending.promise = completeSessionRead({ pending, currentState, unsubscribe, refresh: router.refresh });
    return pending.promise;
  }, [router]);
}

function reusePendingSessionRead({ pending, currentState, reason, shouldRead, policy }: {
  pending: PendingSessionRead;
  currentState: ReturnType<typeof useSessionStore.getState>;
  reason: NonNullable<FetchSessionOptions["reason"]>;
  shouldRead: boolean;
  policy: ReturnType<typeof getSessionFetchPolicy>;
}) {
  if (reason === "manual" || reason === "mutation" || pending.controller.signal.aborted
    || pending.revision !== currentState.sessionRevision) {
    return null;
  }
  if (shouldRead) {
    pending.refreshOnBoundaryChange ||= policy.refreshOnBoundaryChange;
    pending.passive &&= policy.passive;
    if (policy.showLoading) {
      currentState.refetchSession();
    }
  }
  return pending;
}

async function completeSessionRead({ pending, currentState, unsubscribe, refresh }: {
  pending: PendingSessionRead;
  currentState: ReturnType<typeof useSessionStore.getState>;
  unsubscribe: () => void;
  refresh: ReturnType<typeof useRouter>["refresh"];
}) {
  try {
    const nextSession = await fetchSessionFromApi(pending.controller.signal);
    if (pending.controller.signal.aborted) {
      return;
    }

    const refreshRoute = pending.refreshOnBoundaryChange && (currentState.hasHydratedSessionFromServer || currentState.session !== null)
      && getAuthBoundaryKey(currentState.session) !== getAuthBoundaryKey(nextSession);
    unsubscribe();
    currentState.setSession(nextSession);
    if (refreshRoute) {
      refresh();
    }
  } catch (error) {
    if (!pending.controller.signal.aborted) {
      console.warn("Failed to fetch session:", error);
      if (!pending.passive) {
        currentState.clearSession();
      }
    }
  } finally {
    unsubscribe();
    if (sessionRead === pending) {
      sessionRead = null;
    }
  }
}

function getAuthBoundaryKey(session: SessionValidationResult | null) {
  if (!session) {
    return "anonymous";
  }
  return [session.id, session.user.id, session.user.role, session.user.emailVerified ? "verified" : "unverified"].join(":");
}

function hasAuthSessionPresentCookie() {
  if (typeof document === "undefined") {
    return true;
  }
  return document.cookie.split(";").some((cookie) => cookie.trim().startsWith(`${AUTH_SESSION_PRESENT_COOKIE_NAME}=`));
}

async function fetchSessionFromApi(signal: AbortSignal) {
  const { browserHttpClient } = await import("@xsaas/saas-client/runtime/browser-http-client.ts");
  signal.throwIfAborted();
  const { session } = await browserHttpClient.getBrowserSession({}, { signal });
  return session;
}

interface PendingSessionRead {
  controller: AbortController;
  revision: number;
  refreshOnBoundaryChange: boolean;
  passive: boolean;
  promise: Promise<void>;
}
