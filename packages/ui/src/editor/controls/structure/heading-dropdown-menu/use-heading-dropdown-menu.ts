"use client"


import { useEditorMessages } from "@xsaas/ui/editor/messages.tsx"
import { useEffect, useState } from "react"
import type { Editor } from "@tiptap/react"

// --- Hooks ---
import { useTiptapEditor } from "@xsaas/ui/editor/utilities/use-tiptap-editor.ts"

// --- Icons ---
import { HeadingIcon } from "@xsaas/ui/assets/families/editor/headings.ts";

// --- Tiptap UI ---
import {
  headingIcons,
  type Level,
  isHeadingActive,
  canToggle,
  shouldShowButton,
} from "@xsaas/ui/editor/controls/structure/heading-button/use-heading.ts"

export interface UseHeadingDropdownMenuConfig {
  editor?: Editor | null
  levels?: Level[]
  hideWhenUnavailable?: boolean
}

/** @aiusage Read the active heading value from the supplied editor selection; handle the declared fallback or absent value. */
// oxlint-disable-next-line project/no-unused-module-exports -- Tiptap editor modules intentionally expose composable APIs.
export function getActiveHeadingLevel(
  editor: Editor | null,
  levels: Level[] = [1, 2, 3, 4, 5, 6]
): Level | undefined {
  if (!editor || !editor.isEditable) {
    return undefined
  }
  return levels.find((level) => isHeadingActive(editor, level))
}

/** @aiusage Use useHeadingDropdownMenu to derive public command availability/state/callbacks from the supplied editor or EditorContext; register the matching extension. */
export function useHeadingDropdownMenu(config?: UseHeadingDropdownMenuConfig) {
  const t = useEditorMessages()
  const {
    editor: providedEditor,
    levels = [1, 2, 3, 4, 5, 6],
    hideWhenUnavailable = false,
  } = config || {}

  const { editor } = useTiptapEditor(providedEditor)
  const [isVisible, setIsVisible] = useState(true)

  const activeLevel = getActiveHeadingLevel(editor, levels)
  const isActive = isHeadingActive(editor)
  const canToggleState = canToggle(editor)

  useEffect(() => {
    if (!editor) {
      return
    }

    const handleSelectionUpdate = () => {
      setIsVisible(
        shouldShowButton({ editor, hideWhenUnavailable, level: levels })
      )
    }

    handleSelectionUpdate()

    editor.on("selectionUpdate", handleSelectionUpdate)

    return () => {
      editor.off("selectionUpdate", handleSelectionUpdate)
    }
  }, [editor, hideWhenUnavailable, levels])

  return {
    isVisible,
    activeLevel,
    isActive,
    canToggle: canToggleState,
    levels,
    label: t.heading(),
    Icon: activeLevel ? headingIcons[activeLevel] : HeadingIcon,
  }
}
