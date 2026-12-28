/** @aiPurpose Connect table button to the existing editor capabilities. */
"use client"


import { useEditorMessages } from "@xsaas/ui/editor/messages.tsx"
import { forwardRef, useCallback } from "react"

import type { UseTableConfig } from "./use-table"
import {
  TABLE_SHORTCUT_KEY,
  useTable,
} from "./use-table"
import { useTiptapEditor } from "@xsaas/ui/editor/utilities/use-tiptap-editor.ts"
import { parseShortcutKeys } from "@xsaas/ui/editor/utilities/editor-utils.ts"
import type { ButtonProps } from "antd"
import { Button, Tooltip } from "antd"
import { Typography } from "antd"

// oxlint-disable-next-line project/no-unused-module-exports -- Tiptap editor modules intentionally expose composable APIs.
export interface TableButtonProps
  extends Omit<ButtonProps, "type">,
    UseTableConfig {
  text?: string
  showShortcut?: boolean
}

/** @aiPurpose Provide TableShortcutBadge through native Ant Design controls. @aiUsage Render inside the admin provider and the relevant editor context. */
// oxlint-disable-next-line project/no-unused-module-exports -- Tiptap editor modules intentionally expose composable APIs.
export function TableShortcutBadge({
  shortcutKeys = TABLE_SHORTCUT_KEY,
}: {
  shortcutKeys?: string
}) {
  return <Typography.Text keyboard>{parseShortcutKeys({ shortcutKeys })}</Typography.Text>
}

/** @aiPurpose Provide TableButton through native Ant Design controls. @aiUsage Render inside the admin provider and the relevant editor context. */
export const TableButton = forwardRef<
  HTMLButtonElement,
  TableButtonProps
>(
  (
    {
      editor: providedEditor,
      text,
      hideWhenUnavailable = false,
      onInserted,
      rows = 3,
      cols = 3,
      withHeaderRow = true,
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
    } = useTable({
      editor,
      hideWhenUnavailable,
      onInserted,
      rows,
      cols,
      withHeaderRow,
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
          title={t.insertTable()}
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
                <TableShortcutBadge shortcutKeys={shortcutKeys} />
              )}
            </>
          )}
        </Button>
      </Tooltip>
    )
  }
)

TableButton.displayName = "TableButton"
