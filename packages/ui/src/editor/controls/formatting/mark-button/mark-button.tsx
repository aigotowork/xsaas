/** @aiPurpose Connect mark button to the existing editor capabilities. */
"use client"

import { forwardRef, useCallback } from "react"

// --- Lib ---
import { parseShortcutKeys } from "@xsaas/ui/editor/utilities/editor-utils.ts"

// --- Hooks ---
import { useTiptapEditor } from "@xsaas/ui/editor/utilities/use-tiptap-editor.ts"

// --- Tiptap UI ---
import type { Mark, UseMarkConfig } from "./use-mark"
import { MARK_SHORTCUT_KEYS, useMark } from "./use-mark"

// --- UI Primitives ---
import type { ButtonProps } from "antd"
import { Button, Tooltip } from "antd"
import { Typography } from "antd"

// oxlint-disable-next-line project/no-unused-module-exports -- Tiptap editor modules intentionally expose composable APIs.
export interface MarkButtonProps
  extends Omit<ButtonProps, "type">,
    UseMarkConfig {
  text?: string
  showShortcut?: boolean
}

/** @aiPurpose Provide MarkShortcutBadge through native Ant Design controls. @aiUsage Render inside the admin provider and the relevant editor context. */
// oxlint-disable-next-line project/no-unused-module-exports -- Tiptap editor modules intentionally expose composable APIs.
export function MarkShortcutBadge({
  type,
  shortcutKeys = MARK_SHORTCUT_KEYS[type],
}: {
  type: Mark
  shortcutKeys?: string
}) {
  return <Typography.Text keyboard>{parseShortcutKeys({ shortcutKeys })}</Typography.Text>
}

/** @aiPurpose Provide MarkButton through native Ant Design controls. @aiUsage Render inside the admin provider and the relevant editor context. */
export const MarkButton = forwardRef<HTMLButtonElement, MarkButtonProps>(
  (
    {
      editor: providedEditor,
      type,
      text,
      hideWhenUnavailable = false,
      onToggled,
      showShortcut = false,
      onClick,
      children,
      ...buttonProps
    },
    ref
  ) => {
    const { editor } = useTiptapEditor(providedEditor)
    const {
      isVisible,
      handleMark,
      label,
      canToggle,
      isActive,
      Icon,
      shortcutKeys,
    } = useMark({
      editor,
      type,
      hideWhenUnavailable,
      onToggled,
    })

    const handleClick = useCallback(
      (event: React.MouseEvent<HTMLButtonElement>) => {
        onClick?.(event)
        if (event.defaultPrevented) {
          return
        }
        handleMark()
      },
      [handleMark, onClick]
    )

    if (!isVisible) {
      return null
    }

    return (
      <Tooltip title={label}>
        <Button
          htmlType="button" type="text" size="small"
          disabled={!canToggle}
          color={isActive ? "primary" : "default"}
          variant={isActive ? "filled" : "text"}
          data-active-state={isActive ? "on" : "off"}
          role="button"
          aria-label={label}
          aria-pressed={isActive}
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
                <MarkShortcutBadge type={type} shortcutKeys={shortcutKeys} />
              )}
            </>
          )}
        </Button>
      </Tooltip>
    )
  }
)

MarkButton.displayName = "MarkButton"
