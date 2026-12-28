"use client"


import { useEditorMessages } from "@xsaas/ui/editor/messages.tsx"
import { runTiptapCommand } from "@xsaas/ui/editor/utilities/errors.ts"

import { useCallback, useEffect, useState } from "react"
import type { Editor } from "@tiptap/react"

import { getActiveAlertBlockState, subscribeToActiveAlertBlock } from "@xsaas/ui/editor/nodes/alert-block/alert-block-toolbar-state.ts"
import { ALERT_BLOCK_NODE_NAME, type AlertBlockAttrs } from "@xsaas/ui/editor/nodes/alert-block/alert-block-types.ts"
import { AlertCircleIcon } from "@xsaas/ui/assets/families/editor/content.ts";
import { useTiptapEditor } from "@xsaas/ui/editor/utilities/use-tiptap-editor.ts"
import { isNodeInSchema, isNodeTypeSelected } from "@xsaas/ui/editor/utilities/editor-utils.ts"

export interface UseAlertBlockConfig {
  editor?: Editor | null
  hideWhenUnavailable?: boolean
  onInserted?: () => void
}

/** @aiusage Check whether the supplied editor/selection supports the alert block operation before enabling its action; this predicate does not perform the edit. */
// oxlint-disable-next-line project/no-unused-module-exports -- Tiptap editor modules intentionally expose composable APIs.
export function canInsertAlertBlock(editor: Editor | null): boolean {
  if (!editor || !editor.isEditable) {
    return false
  }
  if (!isNodeInSchema(ALERT_BLOCK_NODE_NAME, editor)) {
    return false
  }
  if (isNodeTypeSelected(editor, ["image"])) {
    return false
  }

  return editor.can().insertContent({
    type: ALERT_BLOCK_NODE_NAME,
  })
}

/** @aiusage Perform the guarded alert block command on the supplied editor; observe the boolean result and the existing failure subscription. */
// oxlint-disable-next-line project/no-unused-module-exports -- Tiptap editor modules intentionally expose composable APIs.
export function insertAlertBlock({ editor, displayMessage, attrs }: {
  editor: Editor | null
  displayMessage?: string
  attrs?: AlertBlockAttrs
}): boolean {
  if (!editor || !editor.isEditable) {
    return false
  }
  if (!canInsertAlertBlock(editor)) {
    return false
  }

  return runTiptapCommand({
    id: "insert-alert-block",
    message: "Could not insert the alert block",
    displayMessage,
    command: () => {
      return editor.chain().focus().setAlertBlock(attrs).run()
    },
  })
}

function shouldShowButton(props: {
  editor: Editor | null
  hideWhenUnavailable: boolean
}): boolean {
  const { editor, hideWhenUnavailable } = props

  if (!editor || !editor.isEditable) {
    return false
  }
  if (!isNodeInSchema(ALERT_BLOCK_NODE_NAME, editor)) {
    return false
  }

  if (hideWhenUnavailable) {
    return canInsertAlertBlock(editor)
  }

  return true
}

/** @aiusage Use useAlertBlock to derive public command availability/state/callbacks from the supplied editor or EditorContext; register the matching extension. */
export function useAlertBlock(config?: UseAlertBlockConfig) {
  const t = useEditorMessages()
  const {
    editor: providedEditor,
    hideWhenUnavailable = false,
    onInserted,
  } = config || {}

  const { editor } = useTiptapEditor(providedEditor)
  const [isVisible, setIsVisible] = useState(true)
  const [isEditingAlertBlock, setIsEditingAlertBlock] = useState(false)
  const canInsert = canInsertAlertBlock(editor)
  const isActive = (editor?.isActive(ALERT_BLOCK_NODE_NAME) ?? false) || isEditingAlertBlock

  useEffect(() => {
    const updateActiveState = () => {
      setIsEditingAlertBlock(Boolean(getActiveAlertBlockState()))
    }

    updateActiveState()

    return subscribeToActiveAlertBlock(updateActiveState)
  }, [])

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
    const success = insertAlertBlock({ editor, displayMessage: t.errorAlert(), attrs: { title: t.defaultAlertTitle(), body: t.defaultAlertBody() } })

    if (success) {
      onInserted?.()
    }

    return success
  }, [editor, onInserted, t.format])

  return {
    isVisible,
    isActive,
    canInsert,
    handleInsert,
    label: t.alert(),
    Icon: AlertCircleIcon,
  }
}
