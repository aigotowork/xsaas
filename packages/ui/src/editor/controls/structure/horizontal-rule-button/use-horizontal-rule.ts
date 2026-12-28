"use client"


import { useEditorMessages } from "@xsaas/ui/editor/messages.tsx"
import { runTiptapCommand } from "@xsaas/ui/editor/utilities/errors.ts"

import { useCallback, useEffect, useState } from "react"
import type { Editor } from "@tiptap/react"

import { useTiptapEditor } from "@xsaas/ui/editor/utilities/use-tiptap-editor.ts"
import { HorizontalRuleIcon } from "@xsaas/ui/assets/families/editor/content.ts";
import { isNodeInSchema } from "@xsaas/ui/editor/utilities/editor-utils.ts"

/** @aiusage Use the declared horizontal rule shortcut mapping for display or hotkey binding; format platform symbols with parseShortcutKeys. */
export const HORIZONTAL_RULE_SHORTCUT_KEY = "mod+shift+h"

export interface UseHorizontalRuleConfig {
  editor?: Editor | null
  hideWhenUnavailable?: boolean
  onInserted?: () => void
}

/** @aiusage Check whether the supplied editor/selection supports the horizontal rule operation before enabling its action; this predicate does not perform the edit. */
// oxlint-disable-next-line project/no-unused-module-exports -- Tiptap editor modules intentionally expose composable APIs.
export function canInsertHorizontalRule(editor: Editor | null): boolean {
  if (!editor || !editor.isEditable) {
    return false
  }
  if (!isNodeInSchema("horizontalRule", editor)) {
    return false
  }

  return editor.can().setHorizontalRule()
}

/** @aiusage Perform the guarded horizontal rule command on the supplied editor; observe its boolean result and the existing failure subscription. */
// oxlint-disable-next-line project/no-unused-module-exports -- Tiptap editor modules intentionally expose composable APIs.
export function insertHorizontalRule({ editor, displayMessage }: {
  editor: Editor | null
  displayMessage?: string
}): boolean {
  if (!editor || !editor.isEditable) {
    return false
  }
  if (!canInsertHorizontalRule(editor)) {
    return false
  }

  return runTiptapCommand({
    id: "insert-horizontal-rule",
    message: "Could not insert the horizontal rule",
    displayMessage,
    command: () => {
      return editor.chain().focus().setHorizontalRule().run()
    },
  })
}

/** @aiusage Derive horizontal rule control visibility from the editor and declared hide/availability options; visibility is distinct from enabled state. */
// oxlint-disable-next-line project/no-unused-module-exports -- Tiptap editor modules intentionally expose composable APIs.
export function shouldShowButton(props: {
  editor: Editor | null
  hideWhenUnavailable: boolean
}): boolean {
  const { editor, hideWhenUnavailable } = props

  if (!editor || !editor.isEditable) {
    return false
  }
  if (!isNodeInSchema("horizontalRule", editor)) {
    return false
  }

  if (hideWhenUnavailable) {
    return canInsertHorizontalRule(editor)
  }

  return true
}

/** @aiusage Use useHorizontalRule to derive public command availability/state/callbacks from the supplied editor or EditorContext; register the matching extension. */
export function useHorizontalRule(config?: UseHorizontalRuleConfig) {
  const t = useEditorMessages()
  const {
    editor: providedEditor,
    hideWhenUnavailable = false,
    onInserted,
  } = config || {}

  const { editor } = useTiptapEditor(providedEditor)
  const [isVisible, setIsVisible] = useState<boolean>(true)
  const canInsert = canInsertHorizontalRule(editor)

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

    const success = insertHorizontalRule({ editor, displayMessage: t.errorHorizontalRule() })
    if (success) {
      onInserted?.()
    }
    return success
  }, [editor, onInserted, t.format])

  return {
    isVisible,
    handleInsert,
    canInsert,
    label: t.horizontalRule(),
    shortcutKeys: HORIZONTAL_RULE_SHORTCUT_KEY,
    Icon: HorizontalRuleIcon,
  }
}
