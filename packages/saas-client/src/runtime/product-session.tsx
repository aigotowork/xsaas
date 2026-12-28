"use client";

import { useEffect, useState, type ReactNode } from "react";
import { clientErrorsMessages } from "@xsaas/app/generated/i18n/messages.ts";
import { useMessages } from "@xsaas/i18n/client.ts";
import { Skeleton } from "@xsaas/ui/components/feedback/skeleton.tsx";
import { useFetchSession } from "../hooks/use-fetch-session";
import { useSessionStore } from "./state/session";
import { refreshPublicConfig } from "./state/public-config";
import { usePathname, useRouter, useSearchParams } from "./navigation";
import { useClientReadRevision } from "./completion";
import { PageErrorState } from "../features/feedback/page-error-state";
import type { HttpReadState } from "./use-http-read";

/** @aiPurpose Keep HTTP identity/configuration live and bound to the authoritative session lifetime.
 * @aiUsage Mount once inside the product router; it owns focus/visibility listeners and expiry cleanup. */
export function ProductSessionRuntime() {
  const fetchSession = useFetchSession();
  const revision = useClientReadRevision();
  const pathname = usePathname();
  const session = useSessionStore((state) => state.session);
  useEffect(() => {
    void fetchSession({ reason: revision === 0 ? "initial" : "mutation" });
    void refreshPublicConfig();
  }, [fetchSession, revision, pathname]);
  useEffect(() => {
    function onFocus() {
      void fetchSession({ reason: "focus" });
      void refreshPublicConfig();
    }
    function onVisible() {
      if (document.visibilityState === "visible") {
        void fetchSession({ reason: "visibility" });
        void refreshPublicConfig();
      }
    }
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [fetchSession]);
  useEffect(() => {
    if (!session || session.kind !== "cookie") {
      return;
    }
    const remaining = session.expiresAt - Date.now();
    const timer = window.setTimeout(() => {
      if (Date.now() >= session.expiresAt) {
        useSessionStore.getState().clearSession();
      } else {
        void fetchSession({ reason: "visibility" });
      }
    }, Math.min(Math.max(0, remaining), 2_147_483_647));
    return () => { window.clearTimeout(timer); };
  }, [session, fetchSession]);
  return null;
}

/** @aiPurpose Withhold private product content until the live HTTP session is available.
 * @aiUsage Wrap authenticated routes; a cold mount awaits the real session even without its optional browser hint.
 * @aiBehavior Required bootstrap settles before anonymous admission; acknowledged sign-out unmounts private content while its public document exit owns navigation. */
export function ProductSessionGate({ children, preserveReturnFragment = false }: { children: ReactNode; preserveReturnFragment?: boolean }) {
  const session = useSessionStore((state) => state.session);
  const sessionExit = useSessionStore((state) => state.sessionExit);
  const isLoading = useSessionStore((state) => state.isLoading);
  const router = useRouter();
  const pathname = usePathname();
  const search = useSearchParams();
  const fetchSession = useFetchSession();
  const [bootstrapped, setBootstrapped] = useState(() => useSessionStore.getState().session !== null);
  useEffect(() => {
    if (bootstrapped || sessionExit === "sign-out") {
      return;
    }
    let current = true;
    void fetchSession({ reason: "workspace" }).then(() => {
      if (current) {
        setBootstrapped(true);
      }
    });
    return () => { current = false; };
  }, [bootstrapped, fetchSession, sessionExit]);
  useEffect(() => {
    if (bootstrapped && !isLoading && !session && sessionExit !== "sign-out") {
      const query = search.toString();
      const redirect = pathname + (query ? `?${query}` : "") + (preserveReturnFragment ? window.location.hash : "");
      router.replace(`/sign-in?redirect=${encodeURIComponent(redirect)}`);
    }
  }, [bootstrapped, isLoading, session, sessionExit, pathname, search, router, preserveReturnFragment]);
  if (!bootstrapped || !session) {
    return <ProductLoading />;
  }
  return children;
}

/** @aiPurpose Show a shared pending surface while private HTTP data is loading.
 * @aiUsage Render only for an in-flight read; errors use the recoverable error surface. */
export function ProductLoading() {
  return <div aria-busy="true" className="flex flex-col gap-4 p-6"><Skeleton className="h-8 w-48" /><Skeleton className="h-32 w-full" /></div>;
}

/** @aiPurpose Render HTTP resources with explicit loading, error and usable data states.
 * @aiUsage Supply a useHttpRead state and render its authorized response through children. */
export function HttpResource<Data>({ state, children }: { state: HttpReadState<Data>; children: (data: Data) => ReactNode }) {
  const t = useMessages(clientErrorsMessages);
  if (state.isLoading) {
    return <ProductLoading />;
  }
  if (state.error || state.data === undefined) {
    return <PageErrorState message={state.error ?? t.unexpected()} />;
  }
  return children(state.data);
}
