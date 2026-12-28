/** @aiPurpose Connect color highlight popover to the existing editor capabilities. */
"use client"


import { Button, Divider, Popover, Space, type ButtonProps } from "antd"
import { useState } from "react"
import type { Editor } from "@tiptap/react"
import { useEditorMessages } from "@xsaas/ui/editor/messages.tsx"
import { useTiptapEditor } from "@xsaas/ui/editor/utilities/use-tiptap-editor.ts"
import { BanIcon } from "@xsaas/ui/assets/families/editor/commands.ts";
import { ColorHighlightButton, HIGHLIGHT_COLORS, pickHighlightColorsByValue, useColorHighlight, type HighlightColor, type UseColorHighlightConfig } from "@xsaas/ui/editor/controls/formatting/color-highlight-button/index.tsx"

const DEFAULT_COLORS = pickHighlightColorsByValue([
  "var(--tt-color-highlight-green)", "var(--tt-color-highlight-blue)",
  "var(--tt-color-highlight-red)", "var(--tt-color-highlight-purple)", "var(--tt-color-highlight-yellow)",
])

/** @aiPurpose Provide ColorHighlightPopover through native Ant Design controls. @aiUsage Render inside the admin provider and the relevant editor context. */
export function ColorHighlightPopover({ editor: providedEditor, colors = DEFAULT_COLORS, hideWhenUnavailable = false, onApplied, ...props }: ColorHighlightPopoverProps) {
  const t = useEditorMessages()
  const { editor } = useTiptapEditor(providedEditor)
  const [open, setOpen] = useState(false)
  const { isVisible, canColorHighlight, isActive, Icon } = useColorHighlight({ editor, hideWhenUnavailable })
  if (!isVisible) {
    return null
  }
  return (
    <Popover trigger="click" placement="bottomLeft" open={open} onOpenChange={setOpen} title={t.highlightColors()}
      content={<ColorHighlightPopoverContent editor={editor} colors={colors} onApplied={(result) => {
        setOpen(false)
        onApplied?.(result)
      }} />}>
      <Button {...props} htmlType="button" type="text" size="small" disabled={!canColorHighlight}
        color={isActive ? "primary" : "default"} variant={isActive ? "filled" : "text"}
        aria-label={t.highlightText()} title={t.highlight()} aria-pressed={isActive}
        onMouseDown={(event) => event.preventDefault()} icon={<Icon className="tiptap-button-icon" />} />
    </Popover>
  )
}

/** @aiPurpose Provide ColorHighlightPopoverContent through native Ant Design controls. @aiUsage Render inside the admin provider and the relevant editor context. */
function ColorHighlightPopoverContent({ editor, colors = DEFAULT_COLORS, onApplied }: ColorHighlightPopoverContentProps) {
  const t = useEditorMessages()
  const labels = [t.colorDefault(), t.colorGray(), t.colorBrown(), t.colorOrange(), t.colorYellow(), t.colorGreen(), t.colorBlue(), t.colorPurple(), t.colorPink(), t.colorRed()]
  const { handleRemoveHighlight, canColorHighlight } = useColorHighlight({ editor, onApplied })
  return (
    <Space wrap size="small">
      {colors.map((color) => {
        const index = HIGHLIGHT_COLORS.findIndex((builtIn) => builtIn.value === color.value)
        const label = index < 0 ? color.label : labels[index]
        return <ColorHighlightButton key={color.value} editor={editor} highlightColor={color.value} label={label}
          title={label} aria-label={t.highlightColor( { color: label })} onApplied={onApplied} />
      })}
      <Divider type="vertical" />
      <Button htmlType="button" type="text" size="small" aria-label={t.removeHighlight()} title={t.removeHighlight()}
        disabled={!canColorHighlight} onMouseDown={(event) => event.preventDefault()}
        onClick={() => handleRemoveHighlight()} icon={<BanIcon className="tiptap-button-icon" />} />
    </Space>
  )
}

interface ColorHighlightPopoverContentProps {
  editor?: Editor | null
  colors?: HighlightColor[]
  onApplied?: UseColorHighlightConfig["onApplied"]
}

interface ColorHighlightPopoverProps extends Omit<ButtonProps, "type">, Pick<UseColorHighlightConfig, "editor" | "hideWhenUnavailable" | "onApplied"> {
  colors?: HighlightColor[]
}
