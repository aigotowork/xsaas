/** @aiPurpose Connect text align button to the existing editor capabilities. */
"use client"

import { forwardRef, useCallback } from "react"

// --- Lib ---
import { parseShortcutKeys } from "@xsaas/ui/editor/utilities/editor-utils.ts"

// --- Hooks ---
import { useTiptapEditor } from "@xsaas/ui/editor/utilities/use-tiptap-editor.ts"

// --- Tiptap UI ---
import type {
  TextAlign,
  UseTextAlignConfig,
} from "./use-text-align"
import {
  TEXT_ALIGN_SHORTCUT_KEYS,
  useTextAlign,
} from "./use-text-align"

// --- UI Primitives ---
import type { ButtonProps } from "antd"
import { Button, Tooltip } from "antd"
import { Typography } from "antd"

type IconProps = React.SVGProps<SVGSVGElement>
type IconComponent = ({ className, ...props }: IconProps) => React.ReactElement

// oxlint-disable-next-line project/no-unused-module-exports -- Tiptap editor modules intentionally expose composable APIs.
export interface TextAlignButtonProps
  extends Omit<ButtonProps, "type" | "icon">,
    UseTextAlignConfig {
  text?: string
  showShortcut?: boolean
  icon?: React.MemoExoticComponent<IconComponent> | React.FC<IconProps>
}

/** @aiPurpose Provide TextAlignShortcutBadge through native Ant Design controls. @aiUsage Render inside the admin provider and the relevant editor context. */
// oxlint-disable-next-line project/no-unused-module-exports -- Tiptap editor modules intentionally expose composable APIs.
export function TextAlignShortcutBadge({
  align,
  shortcutKeys = TEXT_ALIGN_SHORTCUT_KEYS[align],
}: {
  align: TextAlign
  shortcutKeys?: string
}) {
  return <Typography.Text keyboard>{parseShortcutKeys({ shortcutKeys })}</Typography.Text>
}

/** @aiPurpose Provide TextAlignButton through native Ant Design controls. @aiUsage Render inside the admin provider and the relevant editor context. */
export const TextAlignButton = forwardRef<
  HTMLButtonElement,
  TextAlignButtonProps
>(
  (
    {
      editor: providedEditor,
      align,
      text,
      hideWhenUnavailable = false,
      onAligned,
      showShortcut = false,
      onClick,
      icon: CustomIcon,
      children,
      ...buttonProps
    },
    ref
  ) => {
    const { editor } = useTiptapEditor(providedEditor)
    const {
      isVisible,
      handleTextAlign,
      label,
      canAlign,
      isActive,
      Icon,
      shortcutKeys,
    } = useTextAlign({
      editor,
      align,
      hideWhenUnavailable,
      onAligned,
    })

    const handleClick = useCallback(
      (event: React.MouseEvent<HTMLButtonElement>) => {
        onClick?.(event)
        if (event.defaultPrevented) {
          return
        }
        handleTextAlign()
      },
      [handleTextAlign, onClick]
    )

    if (!isVisible) {
      return null
    }

    const RenderIcon = CustomIcon ?? Icon

    return (
      <Tooltip title={label}>
        <Button
          htmlType="button" type="text" size="small"
          disabled={!canAlign}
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
          <TextAlignContent align={align} Icon={RenderIcon} text={text} showShortcut={showShortcut} shortcutKeys={shortcutKeys}>{children}</TextAlignContent>
        </Button>
      </Tooltip>
    )
  }
)

TextAlignButton.displayName = "TextAlignButton"

function TextAlignContent({ align, Icon: RenderIcon, text, showShortcut, shortcutKeys, children }: { align: TextAlign; Icon: NonNullable<TextAlignButtonProps["icon"]> | ReturnType<typeof useTextAlign>["Icon"]; text?: string; showShortcut: boolean; shortcutKeys: string; children?: React.ReactNode }) {
  return (
    <>
          {children ?? (
            <>
              <RenderIcon className="tiptap-button-icon" />
              {text && <span className="tiptap-button-text">{text}</span>}
              {showShortcut && (
                <TextAlignShortcutBadge
                  align={align}
                  shortcutKeys={shortcutKeys}
                />
              )}
            </>
          )}
    </>
  );
}
