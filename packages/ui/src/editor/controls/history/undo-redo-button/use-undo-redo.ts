"use client"


import { useEditorMessages } from "@xsaas/ui/editor/messages.tsx"
import { runTiptapCommand } from "@xsaas/ui/editor/utilities/errors.ts"

import { useCallback, useEffect, useState } from "react"
import { type Editor } from "@tiptap/react"

// --- Hooks ---
import { useTiptapEditor } from "@xsaas/ui/editor/utilities/use-tiptap-editor.ts"

// --- Lib ---
import { isNodeTypeSelected } from "@xsaas/ui/editor/utilities/editor-utils.ts"

// --- Icons ---
import { Redo2Icon, Undo2Icon } from "@xsaas/ui/assets/families/editor/commands.ts";


export type UndoRedoAction = "undo" | "redo"

export interface UseUndoRedoConfig {
  editor?: Editor | null
  action: UndoRedoAction
  hideWhenUnavailable?: boolean
  onExecuted?: () => void
}

/** @aiusage Use the declared undo redo shortcut mapping for display or hotkey binding; format platform symbols with parseShortcutKeys. */
export const UNDO_REDO_SHORTCUT_KEYS: Record<UndoRedoAction, string> = {
  undo: "mod+z",
  redo: "mod+shift+z",
}

/** @aiusage Read the fallback undo redo label mapping; user-facing controls obtain translated copy from their caller or locale hook. */
// oxlint-disable-next-line project/no-unused-module-exports -- Tiptap editor modules intentionally expose composable APIs.
export const historyActionLabels: Record<UndoRedoAction, string> = {
  undo: "Undo",
  redo: "Redo",
}

/** @aiusage Select the existing editor SVG for the declared undo redo value; keep the surrounding control accessibly named. */
// oxlint-disable-next-line project/no-unused-module-exports -- Tiptap editor modules intentionally expose composable APIs.
export const historyIcons = {
  undo: Undo2Icon,
  redo: Redo2Icon,
}

/** @aiusage Check whether the supplied editor/selection supports the undo redo operation before enabling its action; this predicate does not perform the edit. */
// oxlint-disable-next-line project/no-unused-module-exports -- Tiptap editor modules intentionally expose composable APIs.
export function canExecuteUndoRedoAction(
  editor: Editor | null,
  action: UndoRedoAction
): boolean {
  if (!editor || !editor.isEditable) {
    return false
  }
  if (isNodeTypeSelected(editor, ["image"])) {
    return false
  }

  return action === "undo" ? editor.can().undo() : editor.can().redo()
}

/** @aiusage Perform the guarded undo redo command on the supplied editor; observe its boolean result and the existing failure subscription. */
// oxlint-disable-next-line project/no-unused-module-exports -- Tiptap editor modules intentionally expose composable APIs.
export function executeUndoRedoAction({ editor, action, displayMessage }: {
  editor: Editor | null
  action: UndoRedoAction
  displayMessage?: string
}): boolean {
  if (!editor || !editor.isEditable) {
    return false
  }
  if (!canExecuteUndoRedoAction(editor, action)) {
    return false
  }

  return runTiptapCommand({
    id: "undo-redo",
    message: `Could not ${action} the change`,
    displayMessage,
    command: () => {
      const chain = editor.chain().focus()
      return action === "undo" ? chain.undo().run() : chain.redo().run()
    },
  })
}

/** @aiusage Derive undo redo control visibility from the editor and declared hide/availability options; visibility is distinct from enabled state. */
// oxlint-disable-next-line project/no-unused-module-exports -- Tiptap editor modules intentionally expose composable APIs.
export function shouldShowButton(props: {
  editor: Editor | null
  hideWhenUnavailable: boolean
  action: UndoRedoAction
}): boolean {
  const { editor, hideWhenUnavailable, action } = props

  if (!editor || !editor.isEditable) {
    return false
  }

  if (hideWhenUnavailable && !editor.isActive("code")) {
    return canExecuteUndoRedoAction(editor, action)
  }

  return true
}

/** @aiusage Use useUndoRedo to derive public command availability/state/callbacks from the supplied editor or EditorContext; register the matching extension. */
export function useUndoRedo(config: UseUndoRedoConfig) {
  const t = useEditorMessages()
  const {
    editor: providedEditor,
    action,
    hideWhenUnavailable = false,
    onExecuted,
  } = config

  const { editor } = useTiptapEditor(providedEditor)
  const [isVisible, setIsVisible] = useState<boolean>(true)
  const canExecute = canExecuteUndoRedoAction(editor, action)

  useEffect(() => {
    if (!editor) {
      return
    }

    const handleUpdate = () => {
      setIsVisible(shouldShowButton({ editor, hideWhenUnavailable, action }))
    }

    handleUpdate()

    editor.on("transaction", handleUpdate)

    return () => {
      editor.off("transaction", handleUpdate)
    }
  }, [editor, hideWhenUnavailable, action])

  const handleAction = useCallback(() => {
    if (!editor) {
      return false
    }

    const success = executeUndoRedoAction({ editor, action, displayMessage: t.format(action === "undo" ? "errorUndo" : "errorRedo") })
    if (success) {
      onExecuted?.()
    }
    return success
  }, [editor, action, onExecuted, t.format])

  return {
    isVisible,
    handleAction,
    canExecute,
    label: t.format(action),
    shortcutKeys: UNDO_REDO_SHORTCUT_KEYS[action],
    Icon: historyIcons[action],
  }
}
