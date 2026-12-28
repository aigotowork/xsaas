import { useSessionStore } from "@xsaas/saas-client/runtime/state/session.ts";
import { adminSessionBoundary } from "./session-boundary";

/** Bind an actual query to identity and navigation, including transports that settle after abort. */
export async function readWithinAdminLifetime<Data>({ signal, read }: {
  signal: AbortSignal;
  read: (signal: AbortSignal) => Promise<Data>;
}): Promise<Data> {
  const identity = adminSessionBoundary(useSessionStore.getState().session);
  const controller = new AbortController();
  const lifetime = AbortSignal.any([signal, controller.signal]);
  const cancel = () => { controller.abort(); };
  const unsubscribeSession = useSessionStore.subscribe((state) => {
    if (adminSessionBoundary(state.session) !== identity) {
      cancel();
    }
  });
  try {
    lifetime.throwIfAborted();
    const data = await read(lifetime);
    if (adminSessionBoundary(useSessionStore.getState().session) !== identity) {
      cancel();
    }
    lifetime.throwIfAborted();
    return data;
  } finally {
    unsubscribeSession();
  }
}
