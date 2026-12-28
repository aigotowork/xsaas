"use client";

import { useEffect, useRef, useState } from "react";
import { clientErrorsMessages } from "@xsaas/app/generated/i18n/messages.ts";
import { useLocale, useMessages } from "@xsaas/i18n/client.ts";
import { getClientReadRevision, subscribeClientReads, useClientReadRevision } from "./completion";
import type { HttpActionResult } from "./action";
import { useSessionStore } from "./state/session";
import { sessionAuthorityBoundary } from "./session-boundary";
import type { InvocationPhase } from "@xsaas/saas-server/contracts/invocation-diagnostic.ts";

export interface HttpReadState<Data> {
  data?: Data;
  error?: string;
  errorCode?: string;
  requestId?: string;
  phase?: InvocationPhase;
  isLoading: boolean;
}

/** Own the read lifetime; identity changes and completion invalidate before late results commit. */
export function useHttpRead<Data>({ key, workspaceId, read }: {
  key: string;
  workspaceId: string | null;
  read: (options: { signal: AbortSignal }) => Promise<HttpActionResult<Data> | undefined>;
}): HttpReadState<Data> & { scopeKey: string } {
  const revision = useClientReadRevision();
  const session = useSessionStore((state) => state.session);
  const authority = sessionAuthorityBoundary(session);
  const locale = useLocale();
  const scopeKey = JSON.stringify([authority, locale, workspaceId, key]);
  const t = useMessages(clientErrorsMessages);
  const latest = useRef({ read, scopeKey, revision });
  latest.current = { read, scopeKey, revision };
  const [state, setState] = useState<HttpReadState<Data> & { revision: number; scopeKey: string }>({ scopeKey, revision, isLoading: true });
  useEffect(() => {
    const controller = new AbortController();
    const identity = { scopeKey, revision };
    const run = latest.current.read;
    const cancel = () => { controller.abort(); };
    const unsubscribeSession = useSessionStore.subscribe((current) => {
      if (sessionAuthorityBoundary(current.session) !== authority) {
        cancel();
      }
    });
    const unsubscribeReads = subscribeClientReads(cancel);
    function isCurrent() {
      return !controller.signal.aborted && latest.current.scopeKey === scopeKey && latest.current.revision === revision
        && sessionAuthorityBoundary(useSessionStore.getState().session) === authority && getClientReadRevision() === revision;
    }
    setState({ ...identity, isLoading: true });
    void Promise.resolve().then(() => {
      controller.signal.throwIfAborted();
      return run({ signal: controller.signal });
    }).then((result) => {
      if (!isCurrent()) {
        return;
      }
      if (!result || result.serverError || result.validationErrors || !("data" in result)) {
        setState({ ...identity, isLoading: false, error: result?.serverError?.message || t.unexpected(), errorCode: result?.serverError?.code,
          requestId: result?.serverError?.requestId, phase: result?.serverError?.phase });
        return;
      }
      setState({ ...identity, isLoading: false, data: result.data });
    }).catch(() => {
      if (isCurrent()) {
        setState({ ...identity, isLoading: false, error: t.unexpected(), errorCode: "NETWORK_ERROR" });
      }
    });
    return () => {
      cancel();
      unsubscribeSession();
      unsubscribeReads();
    };
  }, [scopeKey, revision, authority, t]);
  return state.scopeKey === scopeKey && state.revision === revision ? state : { scopeKey, isLoading: true };
}
