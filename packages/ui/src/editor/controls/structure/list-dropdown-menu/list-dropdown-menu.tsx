/** @aiPurpose Connect list dropdown menu to the existing editor capabilities. */
"use client"


import { Button, Dropdown, type ButtonProps } from "antd"
import { useState } from "react"
import { useEditorMessages } from "@xsaas/ui/editor/messages.tsx"
import { useTiptapEditor } from "@xsaas/ui/editor/utilities/use-tiptap-editor.ts"
import { canToggleList, toggleList, type ListType } from "@xsaas/ui/editor/controls/structure/list-button/use-list.ts"
import { useListDropdownMenu, type UseListDropdownMenuConfig } from "./use-list-dropdown-menu"

const DEFAULT_TYPES: ListType[] = ["bulletList", "orderedList", "taskList"]

/** @aiPurpose Provide ListDropdownMenu through native Ant Design controls. @aiUsage Render inside the admin provider and the relevant editor context. */
export function ListDropdownMenu({ editor: providedEditor, types = DEFAULT_TYPES, hideWhenUnavailable = false, onOpenChange, ...props }: ListDropdownMenuProps) {
  const t = useEditorMessages()
  const { editor } = useTiptapEditor(providedEditor)
  const [open, setOpen] = useState(false)
  const state = useListDropdownMenu({ editor, types, hideWhenUnavailable })
  if (!state.isVisible) {
    return null
  }
  const Icon = state.Icon
  return (
    <Dropdown trigger={["click"]} open={open} onOpenChange={(next) => {
      setOpen(next)
      onOpenChange?.(next)
    }}
      menu={{
        selectedKeys: state.activeType ? [state.activeType] : [],
        items: state.filteredLists.map((option) => ({ key: option.type, label: option.label, disabled: !canToggleList(editor, option.type) })),
        onClick: ({ key }) => {
          const type = types.find((candidate) => candidate === key)
          if (type && toggleList({ editor, type, displayMessage: t.errorList() })) {
            setOpen(false)
          }
        },
      }}>
      <Button {...props} htmlType="button" size="small" type="text" color={state.isActive ? "primary" : "default"} variant={state.isActive ? "filled" : "text"}
        disabled={!state.canToggle} aria-label={t.listOptions()} title={t.list()} aria-pressed={state.isActive}
        onMouseDown={(event) => event.preventDefault()} icon={<Icon className="tiptap-button-icon" />} />
    </Dropdown>
  )
}

interface ListDropdownMenuProps extends Omit<ButtonProps, "type">, UseListDropdownMenuConfig {
  onOpenChange?: (open: boolean) => void
}
