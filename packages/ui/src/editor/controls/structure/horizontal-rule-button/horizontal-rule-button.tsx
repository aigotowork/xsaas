/** @aiPurpose Connect horizontal rule button to the existing editor capabilities. */
"use client"


import { useEditorMessages } from "@xsaas/ui/editor/messages.tsx"
import { forwardRef, useCallback } from "react"

import type { UseHorizontalRuleConfig } from "./use-horizontal-rule"
import {
  HORIZONTAL_RULE_SHORTCUT_KEY,
  useHorizontalRule,
} from "./use-horizontal-rule"
import { useTiptapEditor } from "@xsaas/ui/editor/utilities/use-tiptap-editor.ts"
import { parseShortcutKeys } from "@xsaas/ui/editor/utilities/editor-utils.ts"
import type { ButtonProps } from "antd"
import { Button, Tooltip } from "antd"
import { Typography } from "antd"

// oxlint-disable-next-line project/no-unused-module-exports -- Tiptap editor modules intentionally expose composable APIs.
export interface HorizontalRuleButtonProps
  extends Omit<ButtonProps, "type">,
    UseHorizontalRuleConfig {
  text?: string
  showShortcut?: boolean
}

/** @aiPurpose Provide HorizontalRuleShortcutBadge through native Ant Design controls. @aiUsage Render inside the admin provider and the relevant editor context. */
// oxlint-disable-next-line project/no-unused-module-exports -- Tiptap editor modules intentionally expose composable APIs.
export function HorizontalRuleShortcutBadge({
  shortcutKeys = HORIZONTAL_RULE_SHORTCUT_KEY,
}: {
  shortcutKeys?: string
}) {
  return <Typography.Text keyboard>{parseShortcutKeys({ shortcutKeys })}</Typography.Text>
}

/** @aiPurpose Provide HorizontalRuleButton through native Ant Design controls. @aiUsage Render inside the admin provider and the relevant editor context. */
export const HorizontalRuleButton = forwardRef<
  HTMLButtonElement,
  HorizontalRuleButtonProps
>(
  (
    {
      editor: providedEditor,
      text,
      hideWhenUnavailable = false,
      onInserted,
      showShortcut = false,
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
      canInsert,
      handleInsert,
      label,
      shortcutKeys,
      Icon,
    } = useHorizontalRule({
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
          role="button"
          disabled={!canInsert}
          aria-label={label}
          title={t.insertHorizontalRule()}
          onMouseDown={(event) => event.preventDefault()}
          onClick={handleClick}
          {...buttonProps}
          ref={ref}
        >
          {children ?? (
            <>
              <Icon className="tiptap-button-icon" />
              {text && <span className="tiptap-button-text">{text}</span>}
              {showShortcut && (
                <HorizontalRuleShortcutBadge shortcutKeys={shortcutKeys} />
              )}
            </>
          )}
        </Button>
      </Tooltip>
    )
  }
)

HorizontalRuleButton.displayName = "HorizontalRuleButton"
