/** @aiPurpose Connect table dropdown menu to the existing editor capabilities. */
"use client"


import { useEditorMessages } from "@xsaas/ui/editor/messages.tsx"
import { runTiptapCommand } from "@xsaas/ui/editor/utilities/errors.ts"

import { useCallback, useState } from "react"
import { type Editor } from "@tiptap/react"

import { useTiptapEditor } from "@xsaas/ui/editor/utilities/use-tiptap-editor.ts"
import { ChevronDownIcon } from "@xsaas/ui/assets/families/editor/navigation.ts";
import { TableRowPlusIcon, TableColumnPlusIcon } from "@xsaas/ui/assets/families/editor/structure.ts";

import { TrashIcon } from "@xsaas/ui/assets/families/editor/commands.ts";
import { useTableDropdownMenu } from "./use-table-dropdown-menu"
import { Button, Dropdown, type ButtonProps } from "antd"

// oxlint-disable-next-line project/no-unused-module-exports -- Tiptap editor modules intentionally expose composable APIs.
export interface TableDropdownMenuProps extends Omit<ButtonProps, "type"> {
  editor?: Editor
  hideWhenUnavailable?: boolean
  onOpenChange?: (isOpen: boolean) => void
}

/** @aiPurpose Provide TableDropdownMenu through native Ant Design controls. @aiUsage Render inside the admin provider and the relevant editor context. */
export function TableDropdownMenu({
  editor: providedEditor,
  hideWhenUnavailable = true,
  onOpenChange,
  ...props
}: TableDropdownMenuProps) {
  const t = useEditorMessages()
  const { editor } = useTiptapEditor(providedEditor)
  const [isOpen, setIsOpen] = useState(false)

  const {
    isVisible,
    isActive,
    isInsideTable,
    canAddColumnBefore,
    canAddColumnAfter,
    canDeleteColumn,
    canAddRowBefore,
    canAddRowAfter,
    canDeleteRow,
    canDeleteTable,
    Icon,
  } = useTableDropdownMenu({
    editor,
    hideWhenUnavailable,
  })

  const handleOnOpenChange = useCallback(
    (open: boolean) => {
      setIsOpen(open)
      onOpenChange?.(open)
    },
    [onOpenChange]
  )

  const handleAddColumnBefore = useCallback(() => {
    if (editor && runTiptapCommand({
      id: "add-column-before",
      message: "Could not add the column",
      displayMessage: t.errorAddColumn(),
      command: () => editor.chain().focus().addColumnBefore().run(),
    })) {
      setIsOpen(false)
    }
  }, [editor, t.format])

  const handleAddColumnAfter = useCallback(() => {
    if (editor && runTiptapCommand({
      id: "add-column-after",
      message: "Could not add the column",
      displayMessage: t.errorAddColumn(),
      command: () => editor.chain().focus().addColumnAfter().run(),
    })) {
      setIsOpen(false)
    }
  }, [editor, t.format])

  const handleDeleteColumn = useCallback(() => {
    if (editor && runTiptapCommand({
      id: "delete-column",
      message: "Could not delete the column",
      displayMessage: t.errorDeleteColumn(),
      command: () => editor.chain().focus().deleteColumn().run(),
    })) {
      setIsOpen(false)
    }
  }, [editor, t.format])

  const handleAddRowBefore = useCallback(() => {
    if (editor && runTiptapCommand({
      id: "add-row-before",
      message: "Could not add the row",
      displayMessage: t.errorAddRow(),
      command: () => editor.chain().focus().addRowBefore().run(),
    })) {
      setIsOpen(false)
    }
  }, [editor, t.format])

  const handleAddRowAfter = useCallback(() => {
    if (editor && runTiptapCommand({
      id: "add-row-after",
      message: "Could not add the row",
      displayMessage: t.errorAddRow(),
      command: () => editor.chain().focus().addRowAfter().run(),
    })) {
      setIsOpen(false)
    }
  }, [editor, t.format])

  const handleDeleteRow = useCallback(() => {
    if (editor && runTiptapCommand({
      id: "delete-row",
      message: "Could not delete the row",
      displayMessage: t.errorDeleteRow(),
      command: () => editor.chain().focus().deleteRow().run(),
    })) {
      setIsOpen(false)
    }
  }, [editor, t.format])

  const handleDeleteTable = useCallback(() => {
    if (editor && runTiptapCommand({
      id: "delete-table",
      message: "Could not delete the table",
      displayMessage: t.errorDeleteTable(),
      command: () => editor.chain().focus().deleteTable().run(),
    })) {
      setIsOpen(false)
    }
  }, [editor, t.format])

  if (!isVisible) {
    return null
  }

  return (
    <Dropdown trigger={["click"]} open={isOpen} onOpenChange={handleOnOpenChange} menu={{
      items: [
        { type: "group", key: "columns", label: t.columns(), children: [
          { key: "column-before", label: t.insertColumnBefore(), icon: <TableColumnPlusIcon className="tiptap-button-icon" />, disabled: !canAddColumnBefore, onClick: handleAddColumnBefore },
          { key: "column-after", label: t.insertColumnAfter(), icon: <TableColumnPlusIcon className="tiptap-button-icon" />, disabled: !canAddColumnAfter, onClick: handleAddColumnAfter },
          { key: "column-delete", label: t.deleteColumn(), danger: true, disabled: !canDeleteColumn, onClick: handleDeleteColumn },
        ] },
        { type: "group", key: "rows", label: t.rows(), children: [
          { key: "row-before", label: t.insertRowAbove(), icon: <TableRowPlusIcon className="tiptap-button-icon" />, disabled: !canAddRowBefore, onClick: handleAddRowBefore },
          { key: "row-after", label: t.insertRowBelow(), icon: <TableRowPlusIcon className="tiptap-button-icon" />, disabled: !canAddRowAfter, onClick: handleAddRowAfter },
          { key: "row-delete", label: t.deleteRow(), danger: true, disabled: !canDeleteRow, onClick: handleDeleteRow },
        ] },
        { type: "divider" },
        { key: "table-delete", label: t.deleteTable(), icon: <TrashIcon className="tiptap-button-icon" />, danger: true, disabled: !canDeleteTable, onClick: handleDeleteTable },
      ],
    }}>
      <Button {...props} htmlType="button" size="small" type="text" disabled={!isInsideTable}
        aria-label={t.tableOptions()} title={isInsideTable ? t.tableOptions() : t.selectTableCell()}
        aria-pressed={isActive} onMouseDown={(event) => event.preventDefault()}>
        <Icon className="tiptap-button-icon" /><ChevronDownIcon className="tiptap-button-icon" />
      </Button>
    </Dropdown>
  )
}
