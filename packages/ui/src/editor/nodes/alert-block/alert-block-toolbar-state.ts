import type { AlertVariant } from "@xsaas/ui/components/feedback/alert.tsx"

interface ActiveAlertBlockState {
  setVariant: (variant: AlertVariant) => void
  variant: AlertVariant
}

type Listener = () => void

let activeAlertBlockState: ActiveAlertBlockState | null = null
const listeners = new Set<Listener>()

function notifyListeners() {
  for (const listener of listeners) {
    listener()
  }
}

/** @aiusage Observe active callout selection and unsubscribe on cleanup; do not use this presentation store as durable document state. */
export function getActiveAlertBlockState() {
  return activeAlertBlockState
}

/** @aiusage Observe active callout selection and unsubscribe on cleanup; do not use this presentation store as durable document state. */
export function setActiveAlertBlockState(state: ActiveAlertBlockState | null) {
  activeAlertBlockState = state
  notifyListeners()
}

/** @aiusage Observe active callout selection and unsubscribe on cleanup; do not use this presentation store as durable document state. */
export function subscribeToActiveAlertBlock(listener: Listener) {
  listeners.add(listener)

  return () => {
    listeners.delete(listener)
  }
}
