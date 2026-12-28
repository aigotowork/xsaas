"use client"


import { useEditorMessages } from "@xsaas/ui/editor/messages.tsx"
import { runTiptapCommand } from "@xsaas/ui/editor/utilities/errors.ts"

import { useCallback, useEffect, useState } from "react"
import type { ChainedCommands } from "@tiptap/react"
import { type Editor } from "@tiptap/react"

// --- Hooks ---
import { useTiptapEditor } from "@xsaas/ui/editor/utilities/use-tiptap-editor.ts"

// --- Lib ---
import {
  isExtensionAvailable,
  isNodeTypeSelected,
} from "@xsaas/ui/editor/utilities/editor-utils.ts"

// --- Icons ---
import { AlignCenterIcon, AlignJustifyIcon, AlignLeftIcon, AlignRightIcon } from "@xsaas/ui/assets/families/editor/alignment.ts";




export type TextAlign = "left" | "center" | "right" | "justify"

export interface UseTextAlignConfig {
  editor?: Editor | null
  align: TextAlign
  hideWhenUnavailable?: boolean
  onAligned?: () => void
}

/** @aiusage Use the declared text align shortcut mapping for display or hotkey binding; format platform symbols with parseShortcutKeys. */
export const TEXT_ALIGN_SHORTCUT_KEYS: Record<TextAlign, string> = {
  left: "mod+shift+l",
  center: "mod+shift+e",
  right: "mod+shift+r",
  justify: "mod+shift+j",
}

/** @aiusage Select the existing editor SVG for the declared text align value; keep the surrounding control accessibly named. */
// oxlint-disable-next-line project/no-unused-module-exports -- Tiptap editor modules intentionally expose composable APIs.
export const textAlignIcons = {
  left: AlignLeftIcon,
  center: AlignCenterIcon,
  right: AlignRightIcon,
  justify: AlignJustifyIcon,
}

/** @aiusage Read the fallback text align label mapping; user-facing controls obtain translated copy from their caller or locale hook. */
// oxlint-disable-next-line project/no-unused-module-exports -- Tiptap editor modules intentionally expose composable APIs.
export const textAlignLabels: Record<TextAlign, string> = {
  left: "Align left",
  center: "Align center",
  right: "Align right",
  justify: "Align justify",
}

/** @aiusage Check whether the supplied editor/selection supports the text align operation before enabling its action; this predicate does not perform the edit. */
// oxlint-disable-next-line project/no-unused-module-exports -- Tiptap editor modules intentionally expose composable APIs.
export function canSetTextAlign(
  editor: Editor | null,
  align: TextAlign
): boolean {
  if (!editor || !editor.isEditable) {
    return false
  }
  if (
    !isExtensionAvailable(editor, "textAlign") ||
    isNodeTypeSelected(editor, ["image", "horizontalRule"])
  ) {
    return false
  }

  return editor.can().setTextAlign(align)
}

/** @aiusage Read whether the requested text align state is active on the supplied editor; active state is distinct from command availability. */
// oxlint-disable-next-line project/no-unused-module-exports -- Tiptap editor modules intentionally expose composable APIs.
export function hasSetTextAlign(
  commands: ChainedCommands
): commands is ChainedCommands & {
  setTextAlign: (align: TextAlign) => ChainedCommands
} {
  return "setTextAlign" in commands
}

/** @aiusage Read whether the requested text align state is active on the supplied editor; active state is distinct from command availability. */
// oxlint-disable-next-line project/no-unused-module-exports -- Tiptap editor modules intentionally expose composable APIs.
export function isTextAlignActive(
  editor: Editor | null,
  align: TextAlign
): boolean {
  if (!editor || !editor.isEditable) {
    return false
  }
  return editor.isActive({ textAlign: align })
}

/** @aiusage Perform the guarded text align command on the supplied editor; observe its boolean result and the existing failure subscription. */
// oxlint-disable-next-line project/no-unused-module-exports -- Tiptap editor modules intentionally expose composable APIs.
export function setTextAlign({ editor, align, displayMessage }: {
  editor: Editor | null
  align: TextAlign
  displayMessage?: string
}): boolean {
  if (!editor || !editor.isEditable) {
    return false
  }
  if (!canSetTextAlign(editor, align)) {
    return false
  }

  return runTiptapCommand({
    id: "set-text-align",
    message: "Could not change the text alignment",
    displayMessage,
    command: () => {
      const chain = editor.chain().focus()
      return hasSetTextAlign(chain) && chain.setTextAlign(align).run()
    },
  })
}

/** @aiusage Derive text align control visibility from the editor and declared hide/availability options; visibility is distinct from enabled state. */
// oxlint-disable-next-line project/no-unused-module-exports -- Tiptap editor modules intentionally expose composable APIs.
export function shouldShowButton(props: {
  editor: Editor | null
  hideWhenUnavailable: boolean
  align: TextAlign
}): boolean {
  const { editor, hideWhenUnavailable, align } = props

  if (!editor || !editor.isEditable) {
    return false
  }
  if (!isExtensionAvailable(editor, "textAlign")) {
    return false
  }

  if (hideWhenUnavailable && !editor.isActive("code")) {
    return canSetTextAlign(editor, align)
  }

  return true
}

/** @aiusage Use useTextAlign to derive public command availability/state/callbacks from the supplied editor or EditorContext; register the matching extension. */
export function useTextAlign(config: UseTextAlignConfig) {
  const t = useEditorMessages()
  const {
    editor: providedEditor,
    align,
    hideWhenUnavailable = false,
    onAligned,
  } = config

  const { editor } = useTiptapEditor(providedEditor)
  const [isVisible, setIsVisible] = useState<boolean>(true)
  const canAlign = canSetTextAlign(editor, align)
  const isActive = isTextAlignActive(editor, align)

  useEffect(() => {
    if (!editor) {
      return
    }

    const handleSelectionUpdate = () => {
      setIsVisible(shouldShowButton({ editor, align, hideWhenUnavailable }))
    }

    handleSelectionUpdate()

    editor.on("selectionUpdate", handleSelectionUpdate)

    return () => {
      editor.off("selectionUpdate", handleSelectionUpdate)
    }
  }, [editor, hideWhenUnavailable, align])

  const handleTextAlign = useCallback(() => {
    if (!editor) {
      return false
    }

    const success = setTextAlign({ editor, align, displayMessage: t.errorTextAlign() })
    if (success) {
      onAligned?.()
    }
    return success
  }, [editor, align, onAligned, t.format])

  return {
    isVisible,
    isActive,
    handleTextAlign,
    canAlign,
    label: { left: t.alignLeft(), center: t.alignCenter(), right: t.alignRight(), justify: t.alignJustify() }[align],
    shortcutKeys: TEXT_ALIGN_SHORTCUT_KEYS[align],
    Icon: textAlignIcons[align],
  }
}
