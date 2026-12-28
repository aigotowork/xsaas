"use client"

import type { Editor } from "@tiptap/react"
import { useCurrentEditor } from "@tiptap/react"
import { useCallback, useSyncExternalStore } from "react"

const editorEvents = ["mount", "create", "unmount", "transaction", "update"] as const

/** @aiusage Read the explicitly supplied editor or surrounding EditorContext; handle an absent editor and observe public editor state. */
export function useTiptapEditor(providedEditor?: Editor | null): {
  editor: Editor | null
  editorState?: Editor["state"]
  canCommand?: Editor["can"]
} {
  const { editor: coreEditor } = useCurrentEditor()
  const mainEditor = providedEditor || coreEditor
  const subscribe = useCallback((notify: () => void) => {
    if (!mainEditor) {
      return () => undefined
    }
    for (const event of editorEvents) {
      mainEditor.on(event, notify)
    }
    return () => {
      for (const event of editorEvents) {
        mainEditor.off(event, notify)
      }
    }
  }, [mainEditor])
  const getSnapshot = useCallback(() => {
    return mainEditor && !mainEditor.isDestroyed ? mainEditor.state : null
  }, [mainEditor])

  // Transaction-cached selectors miss view readiness and editor replacement.
  // Native state stays stable between transactions; an absent view exposes no commands.
  const editorState = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot)
  if (!mainEditor || mainEditor.isDestroyed || !editorState) {
    return { editor: null }
  }

  return { editor: mainEditor, editorState, canCommand: mainEditor.can }
}

function getServerSnapshot() {
  return null
}
