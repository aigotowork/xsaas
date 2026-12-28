/** @aiPurpose Connect undo redo button to the existing editor capabilities. */
"use client"

import { forwardRef, useCallback } from "react"

// --- Lib ---
import { parseShortcutKeys } from "@xsaas/ui/editor/utilities/editor-utils.ts"

// --- Hooks ---
import { useTiptapEditor } from "@xsaas/ui/editor/utilities/use-tiptap-editor.ts"

// --- Tiptap UI ---
import type {
  UndoRedoAction,
  UseUndoRedoConfig,
} from "./use-undo-redo"
import {
  UNDO_REDO_SHORTCUT_KEYS,
  useUndoRedo,
} from "./use-undo-redo"

// --- UI Primitives ---
import type { ButtonProps } from "antd"
import { Button, Tooltip } from "antd"
import { Typography } from "antd"

// oxlint-disable-next-line project/no-unused-module-exports -- Tiptap editor modules intentionally expose composable APIs.
export interface UndoRedoButtonProps
  extends Omit<ButtonProps, "type">,
    UseUndoRedoConfig {
  text?: string
  showShortcut?: boolean
}

/** @aiPurpose Provide HistoryShortcutBadge through native Ant Design controls. @aiUsage Render inside the admin provider and the relevant editor context. */
// oxlint-disable-next-line project/no-unused-module-exports -- Tiptap editor modules intentionally expose composable APIs.
export function HistoryShortcutBadge({
  action,
  shortcutKeys = UNDO_REDO_SHORTCUT_KEYS[action],
}: {
  action: UndoRedoAction
  shortcutKeys?: string
}) {
  return <Typography.Text keyboard>{parseShortcutKeys({ shortcutKeys })}</Typography.Text>
}

/** @aiPurpose Provide UndoRedoButton through native Ant Design controls. @aiUsage Render inside the admin provider and the relevant editor context. */
export const UndoRedoButton = forwardRef<
  HTMLButtonElement,
  UndoRedoButtonProps
>(
  (
    {
      editor: providedEditor,
      action,
      text,
      hideWhenUnavailable = false,
      onExecuted,
      showShortcut = false,
      onClick,
      children,
      ...buttonProps
    },
    ref
  ) => {
    const { editor } = useTiptapEditor(providedEditor)
    const { isVisible, handleAction, label, canExecute, Icon, shortcutKeys } =
      useUndoRedo({
        editor,
        action,
        hideWhenUnavailable,
        onExecuted,
      })

    const handleClick = useCallback(
      (event: React.MouseEvent<HTMLButtonElement>) => {
        onClick?.(event)
        if (event.defaultPrevented) {
          return
        }
        handleAction()
      },
      [handleAction, onClick]
    )

    if (!isVisible) {
      return null
    }

    return (
      <Tooltip title={label}>
        <Button
          htmlType="button" type="text" size="small"
          disabled={!canExecute}
          role="button"
          aria-label={label}
          title={label}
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
                <HistoryShortcutBadge
                  action={action}
                  shortcutKeys={shortcutKeys}
                />
              )}
            </>
          )}
        </Button>
      </Tooltip>
    )
  }
)

UndoRedoButton.displayName = "UndoRedoButton"
