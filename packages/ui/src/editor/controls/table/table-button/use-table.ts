"use client"


import { useEditorMessages } from "@xsaas/ui/editor/messages.tsx"
import { runTiptapCommand } from "@xsaas/ui/editor/utilities/errors.ts"

import { useCallback, useEffect, useState } from "react"
import type { Editor } from "@tiptap/react"

import { useTiptapEditor } from "@xsaas/ui/editor/utilities/use-tiptap-editor.ts"
import { TableIcon } from "@xsaas/ui/assets/families/editor/structure.ts";
import { isNodeInSchema } from "@xsaas/ui/editor/utilities/editor-utils.ts"

/** @aiusage Use the declared table shortcut mapping for display or hotkey binding; format platform symbols with parseShortcutKeys. */
export const TABLE_SHORTCUT_KEY = "mod+shift+t"

export interface UseTableConfig {
  editor?: Editor | null
  hideWhenUnavailable?: boolean
  onInserted?: () => void
  rows?: number
  cols?: number
  withHeaderRow?: boolean
}

/** @aiusage Check whether the supplied editor/selection supports the table operation before enabling its action; this predicate does not perform the edit. */
// oxlint-disable-next-line project/no-unused-module-exports -- Tiptap editor modules intentionally expose composable APIs.
export function canInsertTable(editor: Editor | null): boolean {
  if (!editor || !editor.isEditable) {
    return false
  }
  if (!isNodeInSchema("table", editor)) {
    return false
  }

  return true
}

/** @aiusage Perform the guarded table command on the supplied editor; observe the boolean result and the existing failure subscription. */
// oxlint-disable-next-line project/no-unused-module-exports -- Tiptap editor modules intentionally expose composable APIs.
export function insertTable(
  editor: Editor | null,
  options?: { rows?: number; cols?: number; withHeaderRow?: boolean; displayMessage?: string }
): boolean {
  if (!editor || !editor.isEditable) {
    return false
  }
  if (!canInsertTable(editor)) {
    return false
  }

  return runTiptapCommand({
    id: "insert-table",
    message: "Could not insert the table",
    displayMessage: options?.displayMessage,
    command: () => {
      return editor.commands.insertTable({
        rows: options?.rows ?? 3,
        cols: options?.cols ?? 3,
        withHeaderRow: options?.withHeaderRow ?? true,
      })
    },
  })
}

/** @aiusage Derive table control visibility from the editor and declared hide/availability options; visibility is distinct from enabled state. */
// oxlint-disable-next-line project/no-unused-module-exports -- Tiptap editor modules intentionally expose composable APIs.
export function shouldShowButton(props: {
  editor: Editor | null
  hideWhenUnavailable: boolean
}): boolean {
  const { editor, hideWhenUnavailable } = props

  if (!editor || !editor.isEditable) {
    return false
  }
  if (!isNodeInSchema("table", editor)) {
    return false
  }

  if (hideWhenUnavailable) {
    return canInsertTable(editor)
  }

  return true
}

/** @aiusage Use useTable to derive public command availability/state/callbacks from the supplied editor or EditorContext; register the matching extension. */
export function useTable(config?: UseTableConfig) {
  const t = useEditorMessages()
  const {
    editor: providedEditor,
    hideWhenUnavailable = false,
    onInserted,
    rows = 3,
    cols = 3,
    withHeaderRow = true,
  } = config || {}

  const { editor } = useTiptapEditor(providedEditor)
  const [isVisible, setIsVisible] = useState<boolean>(true)
  const canInsert = canInsertTable(editor)
  const isActive = editor?.isActive("table") || false

  useEffect(() => {
    if (!editor) {
      return
    }

    const handleSelectionUpdate = () => {
      setIsVisible(shouldShowButton({ editor, hideWhenUnavailable }))
    }

    handleSelectionUpdate()

    editor.on("selectionUpdate", handleSelectionUpdate)

    return () => {
      editor.off("selectionUpdate", handleSelectionUpdate)
    }
  }, [editor, hideWhenUnavailable])

  const handleInsert = useCallback(() => {
    if (!editor) {
      return false
    }

    const success = insertTable(editor, { rows, cols, withHeaderRow, displayMessage: t.errorTable() })
    if (success) {
      onInserted?.()
    }
    return success
  }, [editor, rows, cols, withHeaderRow, onInserted, t.format])

  return {
    isVisible,
    isActive,
    handleInsert,
    canInsert,
    label: t.insertTable(),
    shortcutKeys: TABLE_SHORTCUT_KEY,
    Icon: TableIcon,
  }
}
