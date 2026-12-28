/** @aiPurpose Connect alert block button to the existing editor capabilities. */
"use client"


import { useEditorMessages } from "@xsaas/ui/editor/messages.tsx"
import { forwardRef, useCallback } from "react"

import type { UseAlertBlockConfig } from "./use-alert-block"
import { useAlertBlock } from "./use-alert-block"
import { useTiptapEditor } from "@xsaas/ui/editor/utilities/use-tiptap-editor.ts"
import type { ButtonProps } from "antd"
import { Button, Tooltip } from "antd"

// oxlint-disable-next-line project/no-unused-module-exports -- Tiptap editor modules intentionally expose composable APIs.
export interface AlertBlockButtonProps
  extends Omit<ButtonProps, "type">,
    UseAlertBlockConfig {
  text?: string
}

/** @aiPurpose Provide AlertBlockButton through native Ant Design controls. @aiUsage Render inside the admin provider and the relevant editor context. */
export const AlertBlockButton = forwardRef<
  HTMLButtonElement,
  AlertBlockButtonProps
>(
  (
    {
      editor: providedEditor,
      text,
      hideWhenUnavailable = false,
      onInserted,
      onClick,
      children,
      ...buttonProps
    },
    ref
  ) => {
    const t = useEditorMessages()
    const { editor } = useTiptapEditor(providedEditor)
    const {
      isVisible,
      isActive,
      canInsert,
      handleInsert,
      label,
      Icon,
    } = useAlertBlock({
      editor,
      hideWhenUnavailable,
      onInserted,
    })

    const handleClick = useCallback(
      (event: React.MouseEvent<HTMLButtonElement>) => {
        onClick?.(event)
        if (event.defaultPrevented) {
          return
        }
        handleInsert()
      },
      [handleInsert, onClick]
    )

    if (!isVisible) {
      return null
    }

    return (
      <Tooltip title={label}>
        <Button
          htmlType="button" type="text" size="small"
          color={isActive ? "primary" : "default"}
          variant={isActive ? "filled" : "text"}
          data-active-state={isActive ? "on" : "off"}
          role="button"
          disabled={!canInsert}
          aria-label={label}
          aria-pressed={isActive}
          title={t.insertAlert()}
          onMouseDown={(event) => event.preventDefault()}
          onClick={handleClick}
          {...buttonProps}
          ref={ref}
        >
          {children ?? (
            <>
              <Icon className="tiptap-button-icon" />
              {text && <span className="tiptap-button-text">{text}</span>}
            </>
          )}
        </Button>
      </Tooltip>
    )
  }
)

AlertBlockButton.displayName = "AlertBlockButton"
