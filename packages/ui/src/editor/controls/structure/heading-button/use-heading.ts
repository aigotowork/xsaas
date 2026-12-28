"use client"

import { runTiptapCommand } from "@xsaas/ui/editor/utilities/errors.ts"

import { type Editor } from "@tiptap/react"

// --- Lib ---
import {
  isNodeInSchema,
  isNodeTypeSelected,
  selectionWithinConvertibleTypes,
  withNormalizedBlockSelection,
} from "@xsaas/ui/editor/utilities/editor-utils.ts"

// --- Icons ---
import { HeadingOneIcon, HeadingTwoIcon, HeadingThreeIcon, HeadingFourIcon, HeadingFiveIcon, HeadingSixIcon } from "@xsaas/ui/assets/families/editor/headings.ts";






export type Level = 1 | 2 | 3 | 4 | 5 | 6

/** @aiusage Select the existing editor SVG for the declared heading value; keep the surrounding control accessibly named. */
export const headingIcons = {
  1: HeadingOneIcon,
  2: HeadingTwoIcon,
  3: HeadingThreeIcon,
  4: HeadingFourIcon,
  5: HeadingFiveIcon,
  6: HeadingSixIcon,
}

/** @aiusage Check whether the supplied editor/selection supports the heading operation before enabling its action; this predicate does not perform the edit. */
export function canToggle(
  editor: Editor | null,
  level?: Level,
  turnInto: boolean = true
): boolean {
  if (!editor || !editor.isEditable) {
    return false
  }
  if (
    !isNodeInSchema("heading", editor) ||
    isNodeTypeSelected(editor, ["image"])
  ) {
    return false
  }

  if (!turnInto) {
    return level
      ? editor.can().setNode("heading", { level })
      : editor.can().setNode("heading")
  }

  // Ensure selection is in nodes we're allowed to convert
  if (
    !selectionWithinConvertibleTypes(editor, [
      "paragraph",
      "heading",
      "bulletList",
      "orderedList",
      "taskList",
      "blockquote",
      "codeBlock",
    ])
  ) {
    return false
  }

  // Either we can set heading directly on the selection,
  // or we can clear formatting/nodes to arrive at a heading.
  return level
    ? editor.can().setNode("heading", { level }) || editor.can().clearNodes()
    : editor.can().setNode("heading") || editor.can().clearNodes()
}

/** @aiusage Read whether the requested heading state is active on the supplied editor; do not treat active state as command availability. */
export function isHeadingActive(
  editor: Editor | null,
  level?: Level | Level[]
): boolean {
  if (!editor || !editor.isEditable) {
    return false
  }

  if (Array.isArray(level)) {
    return level.some((l) => editor.isActive("heading", { level: l }))
  }

  return level
    ? editor.isActive("heading", { level })
    : editor.isActive("heading")
}

/** @aiusage Perform the guarded heading command on the supplied editor; observe the boolean result and the existing failure subscription. */
// oxlint-disable-next-line project/no-unused-module-exports -- Tiptap editor modules intentionally expose composable APIs.
export function toggleHeading({ editor, level, displayMessage }: {
  editor: Editor | null
  level: Level | Level[]
  displayMessage?: string
}): boolean {
  if (!editor || !editor.isEditable) {
    return false
  }

  const levels = Array.isArray(level) ? level : [level]
  const toggleLevel = levels.find((l) => canToggle(editor, l))

  if (!toggleLevel) {
    return false
  }

  return runTiptapCommand({
    id: "toggle-heading",
    message: "Could not change the heading",
    displayMessage,
    command: () =>
      withNormalizedBlockSelection({
        editor,
        toggle: (chain) => {
          const isActive = levels.some((l) =>
            editor.isActive("heading", { level: l })
          )

          const toggle = isActive
            ? chain.setNode("paragraph")
            : chain.setNode("heading", { level: toggleLevel })

          return toggle.run()
        },
      }),
  })
}

/** @aiusage Derive heading control visibility from the editor and declared hide/availability options; visibility is distinct from enabled state. */
export function shouldShowButton(props: {
  editor: Editor | null
  level?: Level | Level[]
  hideWhenUnavailable: boolean
}): boolean {
  const { editor, level, hideWhenUnavailable } = props

  if (!editor || !editor.isEditable) {
    return false
  }
  if (!isNodeInSchema("heading", editor)) {
    return false
  }

  if (hideWhenUnavailable && !editor.isActive("code")) {
    if (Array.isArray(level)) {
      return level.some((l) => canToggle(editor, l))
    }
    return canToggle(editor, level)
  }

  return true
}
