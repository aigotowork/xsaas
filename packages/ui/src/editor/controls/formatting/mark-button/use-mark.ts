"use client"


import { useEditorMessages } from "@xsaas/ui/editor/messages.tsx"
import { runTiptapCommand } from "@xsaas/ui/editor/utilities/errors.ts"

import { useCallback, useEffect, useState } from "react"
import type { Editor } from "@tiptap/react"

// --- Hooks ---
import { useTiptapEditor } from "@xsaas/ui/editor/utilities/use-tiptap-editor.ts"

// --- Lib ---
import { isMarkInSchema, isNodeTypeSelected } from "@xsaas/ui/editor/utilities/editor-utils.ts"

// --- Icons ---
import { BoldIcon, Code2Icon, ItalicIcon, StrikeIcon, SubscriptIcon, SuperscriptIcon, UnderlineIcon } from "@xsaas/ui/assets/families/editor/formatting.ts";







export type Mark =
  | "bold"
  | "italic"
  | "strike"
  | "code"
  | "underline"
  | "superscript"
  | "subscript"

export interface UseMarkConfig {
  editor?: Editor | null
  type: Mark
  hideWhenUnavailable?: boolean
  onToggled?: () => void
}

/** @aiusage Select the existing editor SVG for the declared mark value; keep the surrounding control accessibly named. */
// oxlint-disable-next-line project/no-unused-module-exports -- Tiptap editor modules intentionally expose composable APIs.
export const markIcons = {
  bold: BoldIcon,
  italic: ItalicIcon,
  underline: UnderlineIcon,
  strike: StrikeIcon,
  code: Code2Icon,
  superscript: SuperscriptIcon,
  subscript: SubscriptIcon,
}

/** @aiusage Use the declared mark shortcut mapping for display or hotkey binding; format platform symbols with parseShortcutKeys. */
export const MARK_SHORTCUT_KEYS: Record<Mark, string> = {
  bold: "mod+b",
  italic: "mod+i",
  underline: "mod+u",
  strike: "mod+shift+s",
  code: "mod+e",
  superscript: "mod+.",
  subscript: "mod+,",
}

/** @aiusage Check whether the supplied editor/selection supports the mark operation before enabling its action; this predicate does not perform the edit. */
// oxlint-disable-next-line project/no-unused-module-exports -- Tiptap editor modules intentionally expose composable APIs.
export function canToggleMark(editor: Editor | null, type: Mark): boolean {
  if (!editor || !editor.isEditable) {
    return false
  }
  if (!isMarkInSchema(type, editor) || isNodeTypeSelected(editor, ["image"])) {
    return false
  }

  return editor.can().toggleMark(type)
}

/** @aiusage Read whether the requested mark state is active on the supplied editor; active state is distinct from command availability. */
// oxlint-disable-next-line project/no-unused-module-exports -- Tiptap editor modules intentionally expose composable APIs.
export function isMarkActive(editor: Editor | null, type: Mark): boolean {
  if (!editor || !editor.isEditable) {
    return false
  }
  return editor.isActive(type)
}

/** @aiusage Perform the guarded mark command on the supplied editor; observe its boolean result and the existing failure subscription. */
// oxlint-disable-next-line project/no-unused-module-exports -- Tiptap editor modules intentionally expose composable APIs.
export function toggleMark({ editor, type, displayMessage }: {
  editor: Editor | null
  type: Mark
  displayMessage?: string
}): boolean {
  if (!editor || !editor.isEditable) {
    return false
  }
  if (!canToggleMark(editor, type)) {
    return false
  }

  return runTiptapCommand({
    id: "toggle-mark",
    message: "Could not change the text format",
    displayMessage,
    command: () => editor.chain().focus().toggleMark(type).run(),
  })
}

/** @aiusage Derive mark control visibility from the editor and declared hide/availability options; visibility is distinct from enabled state. */
// oxlint-disable-next-line project/no-unused-module-exports -- Tiptap editor modules intentionally expose composable APIs.
export function shouldShowButton(props: {
  editor: Editor | null
  type: Mark
  hideWhenUnavailable: boolean
}): boolean {
  const { editor, type, hideWhenUnavailable } = props

  if (!editor || !editor.isEditable) {
    return false
  }
  if (!isMarkInSchema(type, editor)) {
    return false
  }

  if (hideWhenUnavailable && !editor.isActive("code")) {
    return canToggleMark(editor, type)
  }

  return true
}

/** @aiusage Format the declared mark identifier for fallback display; keep product-facing translations in the caller. */
// oxlint-disable-next-line project/no-unused-module-exports -- Tiptap editor modules intentionally expose composable APIs.
export function getFormattedMarkName(type: Mark): string {
  return type.charAt(0).toUpperCase() + type.slice(1)
}

/** @aiusage Use useMark to derive public command availability/state/callbacks from the supplied editor or EditorContext; register the matching extension. */
export function useMark(config: UseMarkConfig) {
  const t = useEditorMessages()
  const {
    editor: providedEditor,
    type,
    hideWhenUnavailable = false,
    onToggled,
  } = config

  const { editor } = useTiptapEditor(providedEditor)
  const [isVisible, setIsVisible] = useState<boolean>(true)
  const canToggle = canToggleMark(editor, type)
  const isActive = isMarkActive(editor, type)

  useEffect(() => {
    if (!editor) {
      return
    }

    const handleSelectionUpdate = () => {
      setIsVisible(shouldShowButton({ editor, type, hideWhenUnavailable }))
    }

    handleSelectionUpdate()

    editor.on("selectionUpdate", handleSelectionUpdate)

    return () => {
      editor.off("selectionUpdate", handleSelectionUpdate)
    }
  }, [editor, type, hideWhenUnavailable])

  const handleMark = useCallback(() => {
    if (!editor) {
      return false
    }

    const success = toggleMark({ editor, type, displayMessage: t.errorMark() })
    if (success) {
      onToggled?.()
    }
    return success
  }, [editor, type, onToggled, t.format])

  return {
    isVisible,
    isActive,
    handleMark,
    canToggle,
    label: t.format(type),
    shortcutKeys: MARK_SHORTCUT_KEYS[type],
    Icon: markIcons[type],
  }
}
