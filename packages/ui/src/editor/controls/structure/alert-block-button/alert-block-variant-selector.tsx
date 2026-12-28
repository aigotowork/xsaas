/** @aiPurpose Connect alert block variant selector to the existing editor capabilities. */
"use client"


import { useEditorMessages } from "@xsaas/ui/editor/messages.tsx"
import { runTiptapCommand } from "@xsaas/ui/editor/utilities/errors.ts"

import { useCallback, useEffect, useState } from "react"
import type { Editor } from "@tiptap/react"

import {
  getActiveAlertBlockState,
  subscribeToActiveAlertBlock,
} from "@xsaas/ui/editor/nodes/alert-block/alert-block-toolbar-state.ts"
import { useTiptapEditor } from "@xsaas/ui/editor/utilities/use-tiptap-editor.ts"
import { isNodeInSchema } from "@xsaas/ui/editor/utilities/editor-utils.ts"
import {
  ALERT_BLOCK_NODE_NAME,
  ALERT_BLOCK_VARIANTS,
  DEFAULT_ALERT_BLOCK_VARIANT,
} from "@xsaas/ui/editor/nodes/alert-block/alert-block-types.ts"
import { Select } from "antd"

// oxlint-disable-next-line project/no-unused-module-exports -- Tiptap editor modules intentionally expose composable APIs.
export interface AlertBlockVariantSelectorProps {
  editor?: Editor | null
}

/** @aiPurpose Provide AlertBlockVariantSelector through native Ant Design controls. @aiUsage Render inside the admin provider and the relevant editor context. */
export function AlertBlockVariantSelector({
  editor: providedEditor,
}: AlertBlockVariantSelectorProps) {
  const t = useEditorMessages()
  const variantLabels = {
    default: t.variantDefault(),
    info: t.variantInfo(),
    success: t.variantSuccess(),
    warning: t.variantWarning(),
    destructive: t.variantDestructive(),
  }
  const { editor } = useTiptapEditor(providedEditor)
  const [currentVariant, setCurrentVariant] = useState<string>(
    DEFAULT_ALERT_BLOCK_VARIANT
  )
  const [isEditingAlertBlock, setIsEditingAlertBlock] = useState(false)
  const isInAlertBlock = editor?.isActive(ALERT_BLOCK_NODE_NAME) ?? false
  const shouldShow = isInAlertBlock || isEditingAlertBlock

  useEffect(() => {
    const updateFromActiveAlert = () => {
      const activeAlert = getActiveAlertBlockState()

      setIsEditingAlertBlock(Boolean(activeAlert))

      if (activeAlert) {
        setCurrentVariant(activeAlert.variant)
      }
    }

    updateFromActiveAlert()

    return subscribeToActiveAlertBlock(updateFromActiveAlert)
  }, [])

  useEffect(() => {
    if (!editor || !isNodeInSchema(ALERT_BLOCK_NODE_NAME, editor)) {
      return
    }

    const handleUpdate = () => {
      if (!editor.isActive(ALERT_BLOCK_NODE_NAME)) {
        setCurrentVariant(DEFAULT_ALERT_BLOCK_VARIANT)
        return
      }

      const attrs = editor.getAttributes(ALERT_BLOCK_NODE_NAME) as {
        variant?: string
      }

      setCurrentVariant(attrs.variant ?? DEFAULT_ALERT_BLOCK_VARIANT)
    }

    handleUpdate()
    editor.on("selectionUpdate", handleUpdate)
    editor.on("transaction", handleUpdate)

    return () => {
      editor.off("selectionUpdate", handleUpdate)
      editor.off("transaction", handleUpdate)
    }
  }, [editor])

  const handleVariantChange = useCallback(
    (variant: string) => {
      const activeAlert = getActiveAlertBlockState()

      if (activeAlert) {
        activeAlert.setVariant(variant as (typeof ALERT_BLOCK_VARIANTS)[number])
        setCurrentVariant(variant)
        return
      }

      if (!editor) {
        return
      }

      if (runTiptapCommand({
        id: "set-alert-variant",
        message: "Could not change the alert style",
        displayMessage: t.errorAlertVariant(),
        command: () => editor.chain().focus().updateAttributes(ALERT_BLOCK_NODE_NAME, { variant }).run(),
      })) {
        setCurrentVariant(variant)
      }
    },
    [editor, t.format]
  )

  if (!shouldShow) {
    return null
  }

  return (
    <Select value={currentVariant} onChange={handleVariantChange} size="small" style={{ width: 160 }}
      aria-label={t.alertVariant()} disabled={!editor?.isEditable}
      options={ALERT_BLOCK_VARIANTS.map((variant) => ({ value: variant, label: variantLabels[variant] }))} />
  )
}
