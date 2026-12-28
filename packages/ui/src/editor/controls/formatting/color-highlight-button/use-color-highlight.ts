"use client"


import { useEditorMessages } from "@xsaas/ui/editor/messages.tsx"
import { runTiptapCommand } from "@xsaas/ui/editor/utilities/errors.ts"

import { useCallback, useEffect, useState } from "react"
import { type Editor } from "@tiptap/react"
import { useHotkeys } from "react-hotkeys-hook"

// --- Hooks ---
import { useTiptapEditor } from "@xsaas/ui/editor/utilities/use-tiptap-editor.ts"
import { useIsBreakpoint } from "@xsaas/ui/hooks/viewport/use-is-breakpoint.ts"

// --- Lib ---
import {
  isMarkInSchema,
  isNodeTypeSelected,
  isExtensionAvailable,
} from "@xsaas/ui/editor/utilities/editor-utils.ts"

// --- Icons ---
import { HighlighterIcon } from "@xsaas/ui/assets/families/editor/formatting.ts";

/** @aiusage Use the declared color highlight shortcut mapping for display or hotkey binding; format platform symbols with parseShortcutKeys. */
export const COLOR_HIGHLIGHT_SHORTCUT_KEY = "mod+shift+h"
/** @aiusage Use the supported color highlight options when composing the matching editor control; do not maintain a separate option list. */
// oxlint-disable-next-line project/no-unused-module-exports -- Tiptap editor modules intentionally expose composable APIs.
export const HIGHLIGHT_COLORS = [
  {
    label: "Default background",
    value: "var(--tt-bg-color)",
    border: "var(--tt-bg-color-contrast)",
  },
  {
    label: "Gray background",
    value: "var(--tt-color-highlight-gray)",
    border: "var(--tt-color-highlight-gray-contrast)",
  },
  {
    label: "Brown background",
    value: "var(--tt-color-highlight-brown)",
    border: "var(--tt-color-highlight-brown-contrast)",
  },
  {
    label: "Orange background",
    value: "var(--tt-color-highlight-orange)",
    border: "var(--tt-color-highlight-orange-contrast)",
  },
  {
    label: "Yellow background",
    value: "var(--tt-color-highlight-yellow)",
    border: "var(--tt-color-highlight-yellow-contrast)",
  },
  {
    label: "Green background",
    value: "var(--tt-color-highlight-green)",
    border: "var(--tt-color-highlight-green-contrast)",
  },
  {
    label: "Blue background",
    value: "var(--tt-color-highlight-blue)",
    border: "var(--tt-color-highlight-blue-contrast)",
  },
  {
    label: "Purple background",
    value: "var(--tt-color-highlight-purple)",
    border: "var(--tt-color-highlight-purple-contrast)",
  },
  {
    label: "Pink background",
    value: "var(--tt-color-highlight-pink)",
    border: "var(--tt-color-highlight-pink-contrast)",
  },
  {
    label: "Red background",
    value: "var(--tt-color-highlight-red)",
    border: "var(--tt-color-highlight-red-contrast)",
  },
]
export type HighlightColor = (typeof HIGHLIGHT_COLORS)[number]

// oxlint-disable-next-line project/no-unused-module-exports -- Tiptap editor modules intentionally expose composable APIs.
export type HighlightMode = "mark" | "node"

export interface UseColorHighlightConfig {
  editor?: Editor | null
  highlightColor?: string
  label?: string
  hideWhenUnavailable?: boolean
  mode?: HighlightMode
  onApplied?: ({
    color,
    label,
    mode,
  }: {
    color: string
    label: string
    mode: HighlightMode
  }) => void
}

/** @aiusage Select highlight options by their declared color values; reuse the existing color definitions. */
export function pickHighlightColorsByValue(values: string[]) {
  const colorMap = new Map(
    HIGHLIGHT_COLORS.map((color) => [color.value, color])
  )
  return values
    .map((value) => colorMap.get(value))
    .filter((color): color is (typeof HIGHLIGHT_COLORS)[number] => !!color)
}

/** @aiusage Check whether the supplied editor/selection supports the color highlight operation before enabling its action; this predicate does not perform the edit. */
// oxlint-disable-next-line project/no-unused-module-exports -- Tiptap editor modules intentionally expose composable APIs.
export function canColorHighlight(
  editor: Editor | null,
  mode: HighlightMode = "mark"
): boolean {
  if (!editor || !editor.isEditable) {
    return false
  }

  if (mode === "mark") {
    if (
      !isMarkInSchema("highlight", editor) ||
      isNodeTypeSelected(editor, ["image"])
    ) {
      return false
    }

    return editor.can().setMark("highlight")
  } else {
    if (!isExtensionAvailable(editor, ["nodeBackground"])) {
      return false
    }

    try {
      return editor.can().toggleNodeBackgroundColor("test")
    } catch {
      return false
    }
  }
}

/** @aiusage Read whether the requested color highlight state is active on the supplied editor; active state is distinct from command availability. */
// oxlint-disable-next-line project/no-unused-module-exports -- Tiptap editor modules intentionally expose composable APIs.
export function isColorHighlightActive(
  editor: Editor | null,
  highlightColor?: string,
  mode: HighlightMode = "mark"
): boolean {
  if (!editor || !editor.isEditable) {
    return false
  }

  if (mode === "mark") {
    return highlightColor
      ? editor.isActive("highlight", { color: highlightColor })
      : editor.isActive("highlight")
  } else {
    if (!highlightColor) {
      return false
    }

    try {
      const { state } = editor
      const { selection } = state

      const $pos = selection.$anchor
      for (let depth = $pos.depth; depth >= 0; depth--) {
        const node = $pos.node(depth)
        if (node && node.attrs?.backgroundColor === highlightColor) {
          return true
        }
      }
      return false
    } catch {
      return false
    }
  }
}

/** @aiusage Remove highlight from the supplied editor selection through the guarded command and observe its boolean result. */
// oxlint-disable-next-line project/no-unused-module-exports -- Tiptap editor modules intentionally expose composable APIs.
export function removeHighlight({ editor, mode = "mark", displayMessage }: {
  editor: Editor | null
  mode?: HighlightMode
  displayMessage?: string
}): boolean {
  if (!editor || !editor.isEditable) {
    return false
  }
  if (!canColorHighlight(editor, mode)) {
    return false
  }

  return runTiptapCommand({
    id: "remove-highlight",
    message: "Could not remove the highlight",
    displayMessage,
    command: () => {
      if (mode === "mark") {
        return editor.chain().focus().unsetMark("highlight").run()
      } else {
        return editor.chain().focus().unsetNodeBackgroundColor().run()
      }
    },
  })
}

/** @aiusage Derive color highlight control visibility from the editor and declared hide/availability options; visibility is distinct from enabled state. */
// oxlint-disable-next-line project/no-unused-module-exports -- Tiptap editor modules intentionally expose composable APIs.
export function shouldShowButton(props: {
  editor: Editor | null
  hideWhenUnavailable: boolean
  mode: HighlightMode
}): boolean {
  const { editor, hideWhenUnavailable, mode } = props

  if (!editor || !editor.isEditable) {
    return false
  }

  if (mode === "mark") {
    if (!isMarkInSchema("highlight", editor)) {
      return false
    }
  } else {
    if (!isExtensionAvailable(editor, ["nodeBackground"])) {
      return false
    }
  }

  if (hideWhenUnavailable && !editor.isActive("code")) {
    return canColorHighlight(editor, mode)
  }

  return true
}

/** @aiusage Use useColorHighlight to derive public command availability/state/callbacks from the supplied editor or EditorContext; register the matching extension. */
export function useColorHighlight(config: UseColorHighlightConfig) {
  const t = useEditorMessages()
  const {
    editor: providedEditor,
    label,
    highlightColor,
    hideWhenUnavailable = false,
    mode = "mark",
    onApplied,
  } = config

  const { editor } = useTiptapEditor(providedEditor)
  const isMobile = useIsBreakpoint()
  const [isVisible, setIsVisible] = useState<boolean>(true)
  const canColorHighlightState = canColorHighlight(editor, mode)
  const isActive = isColorHighlightActive(editor, highlightColor, mode)

  useEffect(() => {
    if (!editor) {
      return
    }

    const handleSelectionUpdate = () => {
      setIsVisible(shouldShowButton({ editor, hideWhenUnavailable, mode }))
    }

    handleSelectionUpdate()

    editor.on("selectionUpdate", handleSelectionUpdate)

    return () => {
      editor.off("selectionUpdate", handleSelectionUpdate)
    }
  }, [editor, hideWhenUnavailable, mode])

  const handleColorHighlight = useCallback(() => {
    if (!editor || !canColorHighlightState || !highlightColor || !label) {
      return false
    }

    if (mode === "mark") {
      if (editor.state.storedMarks) {
        const highlightMarkType = editor.schema.marks.highlight
        if (highlightMarkType) {
          const success = runTiptapCommand({
            id: "set-highlight",
            message: "Could not change the highlight",
            displayMessage: t.errorHighlight(),
            command: () => {
              editor.view.dispatch(editor.state.tr.removeStoredMark(highlightMarkType))
              return true
            },
          })
          if (!success) {
            return false
          }
        }
      }

      setTimeout(() => {
        const success = runTiptapCommand({
          id: "set-highlight",
          message: "Could not change the highlight",
          displayMessage: t.errorHighlight(),
          command: () => editor.chain().focus().toggleMark("highlight", { color: highlightColor }).run(),
        })
        if (success) {
          onApplied?.({ color: highlightColor, label, mode })
        }
        return success
      }, 0)

      return true
    } else {
      const success = runTiptapCommand({
        id: "set-highlight",
        message: "Could not change the highlight",
        displayMessage: t.errorHighlight(),
        command: () => editor.chain().focus().toggleNodeBackgroundColor(highlightColor).run(),
      })

      if (success) {
        onApplied?.({ color: highlightColor, label, mode })
      }
      return success
    }
  }, [canColorHighlightState, highlightColor, editor, label, onApplied, mode, t.format])

  const handleRemoveHighlight = useCallback(() => {
    const success = removeHighlight({ editor, mode, displayMessage: t.errorRemoveHighlight() })
    if (success) {
      onApplied?.({ color: "", label: t.removeHighlight(), mode })
    }
    return success
  }, [editor, onApplied, mode, t.format])

  useHotkeys(
    COLOR_HIGHLIGHT_SHORTCUT_KEY,
    (event) => {
      event.preventDefault()
      handleColorHighlight()
    },
    {
      enabled: isVisible && canColorHighlightState,
      enableOnContentEditable: !isMobile,
      enableOnFormTags: true,
    }
  )

  return {
    isVisible,
    isActive,
    handleColorHighlight,
    handleRemoveHighlight,
    canColorHighlight: canColorHighlightState,
    label: label || t.highlight(),
    shortcutKeys: COLOR_HIGHLIGHT_SHORTCUT_KEY,
    Icon: HighlighterIcon,
    mode,
  }
}
