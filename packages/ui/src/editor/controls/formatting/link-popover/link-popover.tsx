/** @aiPurpose Connect link popover to the existing editor capabilities. */
"use client"


import { Button, Input, Popover, Space, type ButtonProps } from "antd"
import { useEffect, useState } from "react"
import { useEditorMessages } from "@xsaas/ui/editor/messages.tsx"
import { useTiptapEditor } from "@xsaas/ui/editor/utilities/use-tiptap-editor.ts"
import { CornerDownLeftIcon, ExternalLinkIcon, TrashIcon } from "@xsaas/ui/assets/families/editor/commands.ts";


import { useLinkPopover, type UseLinkPopoverConfig } from "./use-link-popover"

/** @aiPurpose Provide LinkPopover through native Ant Design controls. @aiUsage Render inside the admin provider and the relevant editor context. */
export function LinkPopover({ editor: providedEditor, hideWhenUnavailable = false, onSetLink, onOpenChange, autoOpenOnLinkActive = false, ...props }: LinkPopoverProps) {
  const t = useEditorMessages()
  const { editor } = useTiptapEditor(providedEditor)
  const [open, setOpen] = useState(false)
  const state = useLinkPopover({ editor, hideWhenUnavailable, onSetLink: () => {
    setOpen(false)
    onSetLink?.()
  } })
  useEffect(() => {
    if (autoOpenOnLinkActive && state.isActive) {
      setOpen(true)
    }
  }, [autoOpenOnLinkActive, state.isActive])
  if (!state.isVisible) {
    return null
  }
  const Icon = state.Icon
  return (
    <Popover trigger="click" placement="bottomLeft" open={open} title={t.link()}
      onOpenChange={(next) => {
        setOpen(next)
        onOpenChange?.(next)
      }} content={<LinkMain {...state} canSet={state.canSet} />}>
      <Button {...props} htmlType="button" size="small" type="text" disabled={!state.canSet}
        color={state.isActive ? "primary" : "default"} variant={state.isActive ? "filled" : "text"}
        aria-label={t.link()} title={t.link()} aria-pressed={state.isActive}
        onMouseDown={(event) => event.preventDefault()} icon={<Icon className="tiptap-button-icon" />} />
    </Popover>
  )
}

function LinkMain({ url, setUrl, setLink, removeLink, openLink, isActive, canSet }: LinkMainProps) {
  const t = useEditorMessages()
  return (
    <Space direction="vertical" style={{ width: "min(320px, calc(100vw - 64px))" }}>
      <Input type="url" aria-label={t.pasteLink()} placeholder={t.pasteLink()} value={url}
        onChange={(event) => setUrl(event.target.value)} autoFocus autoComplete="off"
        onPressEnter={(event) => {
          event.preventDefault()
          setLink()
        }} />
      <Space wrap>
        <Button htmlType="button" type="primary" size="small" disabled={!url || !canSet} onClick={() => setLink()}
          icon={<CornerDownLeftIcon className="tiptap-button-icon" />}>{t.applyLink()}</Button>
        <Button htmlType="button" size="small" disabled={!url} onClick={() => openLink()}
          aria-label={t.openLink()} title={t.openLink()} icon={<ExternalLinkIcon className="tiptap-button-icon" />} />
        <Button htmlType="button" size="small" danger disabled={!isActive || !canSet} onClick={() => removeLink()}
          aria-label={t.removeLink()} title={t.removeLink()} icon={<TrashIcon className="tiptap-button-icon" />} />
      </Space>
    </Space>
  )
}

interface LinkMainProps {
  url: string
  setUrl: (url: string) => void
  setLink: () => void
  removeLink: () => void
  openLink: () => void
  isActive: boolean
  canSet: boolean
}

interface LinkPopoverProps extends Omit<ButtonProps, "type">, UseLinkPopoverConfig {
  onOpenChange?: (open: boolean) => void
  autoOpenOnLinkActive?: boolean
}
