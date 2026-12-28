/** @aiPurpose Connect color highlight button to the existing editor capabilities. */
"use client"


import { useEditorMessages } from "@xsaas/ui/editor/messages.tsx"
import { forwardRef, useCallback, useMemo } from "react"

// --- Lib ---
import { parseShortcutKeys } from "@xsaas/ui/editor/utilities/editor-utils.ts"

// --- Hooks ---
import { useTiptapEditor } from "@xsaas/ui/editor/utilities/use-tiptap-editor.ts"

// --- Tiptap UI ---
import type { UseColorHighlightConfig } from "./use-color-highlight"
import {
  COLOR_HIGHLIGHT_SHORTCUT_KEY,
  useColorHighlight,
} from "./use-color-highlight"

// --- UI Primitives ---
import type { ButtonProps } from "antd"
import { Button, Tooltip } from "antd"
import { Typography } from "antd"

// --- Styles ---
import "@xsaas/ui/editor/controls/formatting/color-highlight-button/color-highlight-button.scss"

// oxlint-disable-next-line project/no-unused-module-exports -- Tiptap editor modules intentionally expose composable APIs.
export interface ColorHighlightButtonProps
  extends Omit<ButtonProps, "type">,
    UseColorHighlightConfig {
  text?: string
  showShortcut?: boolean
}

/** @aiPurpose Provide ColorHighlightShortcutBadge through native Ant Design controls. @aiUsage Render inside the admin provider and the relevant editor context. */
// oxlint-disable-next-line project/no-unused-module-exports -- Tiptap editor modules intentionally expose composable APIs.
export function ColorHighlightShortcutBadge({
  shortcutKeys = COLOR_HIGHLIGHT_SHORTCUT_KEY,
}: {
  shortcutKeys?: string
}) {
  return <Typography.Text keyboard>{parseShortcutKeys({ shortcutKeys })}</Typography.Text>
}

/** @aiPurpose Provide ColorHighlightButton through native Ant Design controls. @aiUsage Render inside the admin provider and the relevant editor context. */
export const ColorHighlightButton = forwardRef<
  HTMLButtonElement,
  ColorHighlightButtonProps
>(
  (
    {
      editor: providedEditor,
      highlightColor,
      label: providedLabel,
      text,
      hideWhenUnavailable = false,
      mode = "mark",
      onApplied,
      showShortcut = false,
      onClick,
      children,
      style,
      ...buttonProps
    },
    ref
  ) => {
    const t = useEditorMessages()
    const { editor } = useTiptapEditor(providedEditor)
    const {
      isVisible,
      canColorHighlight,
      isActive,
      handleColorHighlight,
      label,
      shortcutKeys,
    } = useColorHighlight({
      editor,
      highlightColor,
      label: providedLabel || text || t.toggleHighlight( { color: highlightColor ?? "" }),
      hideWhenUnavailable,
      mode,
      onApplied,
    })

    const handleClick = useCallback(
      (event: React.MouseEvent<HTMLButtonElement>) => {
        onClick?.(event)
        if (event.defaultPrevented) {
          return
        }
        handleColorHighlight()
      },
      [handleColorHighlight, onClick]
    )

    const buttonStyle = useMemo(
      () =>
        ({
          ...style,
          "--highlight-color": highlightColor,
        }) as React.CSSProperties,
      [highlightColor, style]
    )

    if (!isVisible) {
      return null
    }

    return (
      <Tooltip title={label}>
        <Button
          htmlType="button" type="text" size="small"
          {...highlightAppearance(isActive)}
          role="button"
          disabled={!canColorHighlight}
          aria-label={label}
          aria-pressed={isActive}
          title={label}
          onMouseDown={(event) => event.preventDefault()}
          onClick={handleClick}
          style={buttonStyle}
          {...buttonProps}
          ref={ref}
        >
          <ColorHighlightContent highlightColor={highlightColor} text={text} showShortcut={showShortcut} shortcutKeys={shortcutKeys}>{children}</ColorHighlightContent>
        </Button>
      </Tooltip>
    )
  }
)

ColorHighlightButton.displayName = "ColorHighlightButton"

function highlightAppearance(active: boolean): Pick<ButtonProps, "color" | "variant"> & { "data-active-state": "on" | "off" } {
  return active
    ? { color: "primary", variant: "filled", "data-active-state": "on" }
    : { color: "default", variant: "text", "data-active-state": "off" };
}

function ColorHighlightContent({ highlightColor, text, showShortcut, shortcutKeys, children }: { highlightColor: ColorHighlightButtonProps["highlightColor"]; text?: string; showShortcut: boolean; shortcutKeys: string; children?: React.ReactNode }) {
  return (
    <>
          {children ?? (
            <>
              <span
                className="tiptap-button-highlight"
                style={
                  { "--highlight-color": highlightColor } as React.CSSProperties
                }
              />
              {text && <span className="tiptap-button-text">{text}</span>}
              {showShortcut && (
                <ColorHighlightShortcutBadge shortcutKeys={shortcutKeys} />
              )}
            </>
          )}
    </>
  );
}
