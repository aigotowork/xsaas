/** Browser reads share a revision; completion invalidates HTTP data without a framework reload. */
import { useSyncExternalStore } from "react";

let revision = 0;
const listeners = new Set<() => void>();

export function invalidateClientReads() {
  revision += 1;
  for (const listener of listeners) {
    listener();
  }
}

export function useClientReadRevision() {
  return useSyncExternalStore(subscribeClientReads, getClientReadRevision, getServerRevision);
}

export function subscribeClientReads(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export function getClientReadRevision() {
  return revision;
}

function getServerRevision() {
  return 0;
}
