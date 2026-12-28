"use client"

import { useEffect, useState } from "react"
import type { Editor } from "@tiptap/react"

import { useTiptapEditor } from "@xsaas/ui/editor/utilities/use-tiptap-editor.ts"
import { TableIcon } from "@xsaas/ui/assets/families/editor/structure.ts";
import { isNodeInSchema } from "@xsaas/ui/editor/utilities/editor-utils.ts"

// oxlint-disable-next-line project/no-unused-module-exports -- Tiptap editor modules intentionally expose composable APIs.
export interface UseTableDropdownMenuConfig {
  editor?: Editor | null
  hideWhenUnavailable?: boolean
}

/** @aiusage Derive table control visibility from the editor and declared hide/availability options; visibility is distinct from enabled state. */
// oxlint-disable-next-line project/no-unused-module-exports -- Tiptap editor modules intentionally expose composable APIs.
export function shouldShowTableMenu(props: {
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

  if (hideWhenUnavailable && !editor.isActive("table")) {
    return false
  }

  return true
}

/** @aiusage Use useTableDropdownMenu to derive public command availability/state/callbacks from the supplied editor or EditorContext; register the matching extension. */
export function useTableDropdownMenu(config?: UseTableDropdownMenuConfig) {
  const { editor: providedEditor, hideWhenUnavailable = false } = config || {}

  const { editor } = useTiptapEditor(providedEditor)
  const [isVisible, setIsVisible] = useState<boolean>(true)
  const isActive = editor?.isActive("table") || false

  useEffect(() => {
    if (!editor) {
      return
    }

    const handleSelectionUpdate = () => {
      setIsVisible(shouldShowTableMenu({ editor, hideWhenUnavailable }))
    }

    handleSelectionUpdate()

    editor.on("selectionUpdate", handleSelectionUpdate)

    return () => {
      editor.off("selectionUpdate", handleSelectionUpdate)
    }
  }, [editor, hideWhenUnavailable])

  const isInsideTable = editor?.isActive("table") || false

  return {
    isVisible,
    isActive,
    isInsideTable,
    canAddColumnBefore: isInsideTable,
    canAddColumnAfter: isInsideTable,
    canDeleteColumn: isInsideTable,
    canAddRowBefore: isInsideTable,
    canAddRowAfter: isInsideTable,
    canDeleteRow: isInsideTable,
    canDeleteTable: isInsideTable,
    canMergeCells: isInsideTable,
    canSplitCell: isInsideTable,
    Icon: TableIcon,
  }
}
