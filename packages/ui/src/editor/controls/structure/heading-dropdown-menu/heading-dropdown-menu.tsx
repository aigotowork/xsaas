/** @aiPurpose Connect heading dropdown menu to the existing editor capabilities. */
"use client"


import { Button, Dropdown, type ButtonProps } from "antd"
import { useState } from "react"
import { useEditorMessages } from "@xsaas/ui/editor/messages.tsx"
import { useTiptapEditor } from "@xsaas/ui/editor/utilities/use-tiptap-editor.ts"
import { canToggle, toggleHeading } from "@xsaas/ui/editor/controls/structure/heading-button/use-heading.ts"
import { useHeadingDropdownMenu, type UseHeadingDropdownMenuConfig } from "./use-heading-dropdown-menu"

const DEFAULT_LEVELS: NonNullable<UseHeadingDropdownMenuConfig["levels"]> = [1, 2, 3, 4, 5, 6]

/** @aiPurpose Provide HeadingDropdownMenu through native Ant Design controls. @aiUsage Render inside the admin provider and the relevant editor context. */
export function HeadingDropdownMenu({ editor: providedEditor, levels = DEFAULT_LEVELS, hideWhenUnavailable = false, onOpenChange, ...props }: HeadingDropdownMenuProps) {
  const t = useEditorMessages()
  const { editor } = useTiptapEditor(providedEditor)
  const [open, setOpen] = useState(false)
  const state = useHeadingDropdownMenu({ editor, levels, hideWhenUnavailable })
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
        selectedKeys: state.activeLevel ? [String(state.activeLevel)] : [],
        items: levels.map((level) => ({ key: String(level), label: t.headingLevel( { level }), disabled: !canToggle(editor, level) })),
        onClick: ({ key }) => {
          const level = levels.find((candidate) => String(candidate) === key)
          if (level && toggleHeading({ editor, level, displayMessage: t.errorHeading() })) {
            setOpen(false)
          }
        },
      }}>
      <Button {...props} htmlType="button" size="small" type="text" color={state.isActive ? "primary" : "default"} variant={state.isActive ? "filled" : "text"}
        disabled={!state.canToggle} aria-label={t.formatHeading()} title={t.heading()} aria-pressed={state.isActive}
        onMouseDown={(event) => event.preventDefault()} icon={<Icon className="tiptap-button-icon" />} />
    </Dropdown>
  )
}

interface HeadingDropdownMenuProps extends Omit<ButtonProps, "type">, UseHeadingDropdownMenuConfig {
  onOpenChange?: (open: boolean) => void
}
