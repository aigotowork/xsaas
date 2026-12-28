"use client";

import { useSuspenseQuery } from "@tanstack/react-query";
import { useLocale } from "@xsaas/i18n/client.ts";
import { useSessionStore } from "@xsaas/saas-client/runtime/state/session.ts";

import { adminSessionBoundary } from "./session-boundary";
import { readWithinAdminLifetime } from "./read-lifetime";

const ADMIN_READ_FRESHNESS_MS = 30_000;

/** @aiPurpose Share independent administration reads without leaking results across identities or locales. @aiUsage Pass a stable semantic key and forward the supplied signal to the generated cookie client. */
export function useAdminRead<Data>({ key, read }: {
  key: readonly unknown[];
  read: (signal: AbortSignal) => Promise<Data>;
}): Data {
  const locale = useLocale();
  const session = useSessionStore((state) => state.session);
  const identity = adminSessionBoundary(session);
  return useSuspenseQuery({
    queryKey: ["admin", identity, locale, ...key],
    queryFn: ({ signal }) => readWithinAdminLifetime({ signal, read }),
    retry: false,
    staleTime: ADMIN_READ_FRESHNESS_MS,
  }).data;
}
