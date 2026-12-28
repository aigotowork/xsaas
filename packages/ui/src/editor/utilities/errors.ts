/** @aiPurpose Report editor command failures through a presentation-independent notification subscription. */
const ERROR_ID_PREFIX = "tiptap:"
const errorListeners = new Set<(notice: TiptapErrorNotice) => void>()

/** @aiPurpose Preserve diagnostics and publish one localized failure notice. @aiUsage Subscribe from the editor; render the stable notice ID through App.useApp. */
export function reportTiptapError({ id, message, displayMessage, displayDescription, error }: TiptapErrorOptions): void {
  console.error(message, error)
  const showDiagnosticDetail = displayMessage === undefined || displayMessage === message
  const notice = {
    id: `${ERROR_ID_PREFIX}${id}`,
    message: displayMessage ?? message,
    description: displayDescription === null
      ? undefined
      : displayDescription ?? (showDiagnosticDetail && error instanceof Error ? error.message : undefined),
  }
  for (const listener of errorListeners) {
    listener(notice)
  }
}

/** @aiPurpose Retain the command success contract and report thrown or rejected edits. @aiUsage Call with the existing command and its localized error copy. */
export function runTiptapCommand({ command, ...errorOptions }: TiptapCommandOptions): boolean {
  try {
    if (command()) {
      return true
    }
  } catch (error) {
    reportTiptapError({ ...errorOptions, error })
    return false
  }
  reportTiptapError(errorOptions)
  return false
}

/** @aiPurpose Connect editor presentation without importing UI into shared command utilities. @aiUsage Return the unsubscribe function from the consumer effect. */
export function subscribeToTiptapErrors(listener: (notice: TiptapErrorNotice) => void): () => void {
  errorListeners.add(listener)
  return () => {
    errorListeners.delete(listener)
  }
}

export interface TiptapErrorNotice {
  id: string
  message: string
  description?: string
}

interface TiptapErrorOptions {
  id: string
  message: string
  displayMessage?: string
  displayDescription?: string | null
  error?: unknown
}

interface TiptapCommandOptions extends Omit<TiptapErrorOptions, "error"> {
  command: () => boolean
}
