"use client"


import { useEditorMessages } from "@xsaas/ui/editor/messages.tsx"
import { runTiptapCommand } from "@xsaas/ui/editor/utilities/errors.ts"

import { useCallback, useEffect, useState } from "react"
import { type Editor } from "@tiptap/react"

// --- Hooks ---
import { useTiptapEditor } from "@xsaas/ui/editor/utilities/use-tiptap-editor.ts"

// --- Lib ---
import {
  isNodeInSchema,
  isNodeTypeSelected,
  selectionWithinConvertibleTypes,
  withNormalizedBlockSelection,
} from "@xsaas/ui/editor/utilities/editor-utils.ts"

// --- Icons ---
import { CodeBlockIcon } from "@xsaas/ui/assets/families/editor/content.ts";

/** @aiusage Use the declared code block shortcut mapping for display or hotkey binding; format platform symbols with parseShortcutKeys. */
export const CODE_BLOCK_SHORTCUT_KEY = "mod+alt+c"

export interface UseCodeBlockConfig {
  editor?: Editor | null
  hideWhenUnavailable?: boolean
  onToggled?: () => void
}

/** @aiusage Check whether the supplied editor/selection supports the code block operation before enabling its action; this predicate does not perform the edit. */
// oxlint-disable-next-line project/no-unused-module-exports -- Tiptap editor modules intentionally expose composable APIs.
export function canToggle(
  editor: Editor | null,
  turnInto: boolean = true
): boolean {
  if (!editor || !editor.isEditable) {
    return false
  }
  if (
    !isNodeInSchema("codeBlock", editor) ||
    isNodeTypeSelected(editor, ["image"])
  ) {
    return false
  }

  if (!turnInto) {
    return editor.can().toggleNode("codeBlock", "paragraph")
  }

  // Ensure selection is in nodes we're allowed to convert
  if (
    !selectionWithinConvertibleTypes(editor, [
      "paragraph",
      "heading",
      "bulletList",
      "orderedList",
      "taskList",
      "blockquote",
      "codeBlock",
    ])
  ) {
    return false
  }

  // Either we can toggle code block directly on the selection,
  // or we can clear formatting/nodes to arrive at a code block.
  return (
    editor.can().toggleNode("codeBlock", "paragraph") ||
    editor.can().clearNodes()
  )
}

/** @aiusage Perform the guarded code block command on the supplied editor; observe the boolean result and the existing failure subscription. */
// oxlint-disable-next-line project/no-unused-module-exports -- Tiptap editor modules intentionally expose composable APIs.
export function toggleCodeBlock({ editor, displayMessage }: {
  editor: Editor | null
  displayMessage?: string
}): boolean {
  if (!editor || !editor.isEditable) {
    return false
  }
  if (!canToggle(editor)) {
    return false
  }

  return runTiptapCommand({
    id: "toggle-code-block",
    message: "Could not change the code block",
    displayMessage,
    command: () =>
      withNormalizedBlockSelection({
        editor,
        toggle: (chain) => {
          const toggle = editor.isActive("codeBlock")
            ? chain.setNode("paragraph")
            : chain.toggleNode("codeBlock", "paragraph")

          return toggle.run()
        },
      }),
  })
}

/** @aiusage Derive code block control visibility from the editor and declared hide/availability options; visibility is distinct from enabled state. */
// oxlint-disable-next-line project/no-unused-module-exports -- Tiptap editor modules intentionally expose composable APIs.
export function shouldShowButton(props: {
  editor: Editor | null
  hideWhenUnavailable: boolean
}): boolean {
  const { editor, hideWhenUnavailable } = props

  if (!editor || !editor.isEditable) {
    return false
  }
  if (!isNodeInSchema("codeBlock", editor)) {
    return false
  }

  if (hideWhenUnavailable && !editor.isActive("code")) {
    return canToggle(editor)
  }

  return true
}

/** @aiusage Use useCodeBlock to derive public command availability/state/callbacks from the supplied editor or EditorContext; register the matching extension. */
export function useCodeBlock(config?: UseCodeBlockConfig) {
  const t = useEditorMessages()
  const {
    editor: providedEditor,
    hideWhenUnavailable = false,
    onToggled,
  } = config || {}

  const { editor } = useTiptapEditor(providedEditor)
  const [isVisible, setIsVisible] = useState<boolean>(true)
  const canToggleState = canToggle(editor)
  const isActive = editor?.isActive("codeBlock") || false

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

  const handleToggle = useCallback(() => {
    if (!editor) {
      return false
    }

    const success = toggleCodeBlock({ editor, displayMessage: t.errorCodeBlock() })
    if (success) {
      onToggled?.()
    }
    return success
  }, [editor, onToggled, t.format])

  return {
    isVisible,
    isActive,
    handleToggle,
    canToggle: canToggleState,
    label: t.codeBlock(),
    shortcutKeys: CODE_BLOCK_SHORTCUT_KEY,
    Icon: CodeBlockIcon,
  }
}
