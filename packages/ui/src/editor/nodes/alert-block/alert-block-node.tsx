/** @aiPurpose Edit alert attributes through native controls while keeping the static renderer independent. */
"use client"


import { Alert, Input, Space } from "antd"
import { useCallback, useEffect, useRef } from "react"
import { NodeViewWrapper, type NodeViewProps } from "@tiptap/react"
import { useEditorMessages } from "@xsaas/ui/editor/messages.tsx"
import { useTiptapEditor } from "@xsaas/ui/editor/utilities/use-tiptap-editor.ts"
import { runTiptapCommand } from "@xsaas/ui/editor/utilities/errors.ts"
import { ALERT_BLOCK_NODE_NAME, normalizeAlertBlockAttrs } from "./alert-block-types"
import { getActiveAlertBlockState, setActiveAlertBlockState } from "./alert-block-toolbar-state"

/** @aiPurpose Provide AlertBlockNode through native Ant Design controls. @aiUsage Render inside the admin provider and the relevant editor context. */
export function AlertBlockNode({ node, editor: providedEditor, selected, updateAttributes }: NodeViewProps) {
  const t = useEditorMessages()
  const { editor } = useTiptapEditor(providedEditor)
  const { title, body, variant } = normalizeAlertBlockAttrs(node.attrs)
  const alertRef = useRef<HTMLDivElement>(null)
  const publishedState = useRef<ReturnType<typeof getActiveAlertBlockState>>(null)
  const editable = Boolean(editor?.isEditable)

  const updateAlert = useCallback((attrs: Parameters<typeof updateAttributes>[0]) => {
    if (!editor?.isEditable) {
      return false
    }
    return runTiptapCommand({
      id: "alert-block-update", message: "Could not update the alert", displayMessage: t.errorAlertUpdate(),
      command: () => {
        updateAttributes(attrs)
        return true
      },
    })
  }, [editor, updateAttributes, t.format])

  const setFocusedAlertState = useCallback(() => {
    const state: NonNullable<ReturnType<typeof getActiveAlertBlockState>> = { variant, setVariant: (nextVariant) => {
      updateAlert({ variant: nextVariant })
    } }
    publishedState.current = state
    setActiveAlertBlockState(state)
  }, [updateAlert, variant])

  const clearInactiveAlert = useCallback(() => {
    const focused = document.activeElement
    if (publishedState.current && getActiveAlertBlockState() === publishedState.current && !alertRef.current?.contains(focused) && !focused?.closest(".simple-editor-toolbar, .ant-select-dropdown")) {
      setActiveAlertBlockState(null)
    }
  }, [])

  useEffect(() => {
    if (alertRef.current?.contains(document.activeElement)) {
      setFocusedAlertState()
    }
  }, [setFocusedAlertState])

  useEffect(() => {
    editor?.on("selectionUpdate", clearInactiveAlert)
    return () => {
      editor?.off("selectionUpdate", clearInactiveAlert)
      if (publishedState.current && getActiveAlertBlockState() === publishedState.current) {
        setActiveAlertBlockState(null)
      }
    }
  }, [editor, clearInactiveAlert])

  return (
    <NodeViewWrapper className="not-prose my-6" data-type={ALERT_BLOCK_NODE_NAME} data-variant={variant} contentEditable={false}>
      <div ref={alertRef} onFocusCapture={setFocusedAlertState} onBlurCapture={() => {
        requestAnimationFrame(clearInactiveAlert)
      }}>
        <Alert showIcon type={variant === "destructive" ? "error" : variant === "default" ? "info" : variant}
          className={selected ? "tiptap-alert-selected" : undefined}
          message={<Input aria-label={t.alertTitle()} value={title} disabled={!editable}
            onChange={(event) => updateAlert({ title: event.target.value })} />}
          description={<Space direction="vertical" style={{ width: "100%" }}>
            <Input.TextArea aria-label={t.alertBody()} value={body} disabled={!editable} autoSize={{ minRows: 2 }}
              onChange={(event) => updateAlert({ body: event.target.value })} />
          </Space>} />
      </div>
    </NodeViewWrapper>
  )
}
