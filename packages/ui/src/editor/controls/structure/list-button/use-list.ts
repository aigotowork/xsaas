"use client"

import { runTiptapCommand } from "@xsaas/ui/editor/utilities/errors.ts"

import { type Editor } from "@tiptap/react"

// --- Icons ---
import { ListIcon, ListOrderedIcon, ListTodoIcon } from "@xsaas/ui/assets/families/editor/structure.ts";



// --- Lib ---
import {
  isNodeInSchema,
  isNodeTypeSelected,
  selectionWithinConvertibleTypes,
  withNormalizedBlockSelection,
} from "@xsaas/ui/editor/utilities/editor-utils.ts"

export type ListType = "bulletList" | "orderedList" | "taskList"

/** @aiusage Select the existing editor SVG for the declared list value; keep the surrounding control accessibly named. */
export const listIcons = {
  bulletList: ListIcon,
  orderedList: ListOrderedIcon,
  taskList: ListTodoIcon,
}

/** @aiusage Check whether the supplied editor/selection supports the list operation before enabling its action; this predicate does not perform the edit. */
export function canToggleList(
  editor: Editor | null,
  type: ListType,
  turnInto: boolean = true
): boolean {
  if (!editor || !editor.isEditable) {
    return false
  }
  if (!isNodeInSchema(type, editor) || isNodeTypeSelected(editor, ["image"])) {
    return false
  }

  if (!turnInto) {
    switch (type) {
      case "bulletList":
        return editor.can().toggleBulletList()
      case "orderedList":
        return editor.can().toggleOrderedList()
      case "taskList":
        return editor.can().toggleList("taskList", "taskItem")
      default:
        return false
    }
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

  // Either we can set list directly on the selection,
  // or we can clear formatting/nodes to arrive at a list.
  switch (type) {
    case "bulletList":
      return editor.can().toggleBulletList() || editor.can().clearNodes()
    case "orderedList":
      return editor.can().toggleOrderedList() || editor.can().clearNodes()
    case "taskList":
      return (
        editor.can().toggleList("taskList", "taskItem") ||
        editor.can().clearNodes()
      )
    default:
      return false
  }
}

/** @aiusage Read whether the requested list state is active on the supplied editor; active state is distinct from command availability. */
export function isListActive(editor: Editor | null, type: ListType): boolean {
  if (!editor || !editor.isEditable) {
    return false
  }

  switch (type) {
    case "bulletList":
      return editor.isActive("bulletList")
    case "orderedList":
      return editor.isActive("orderedList")
    case "taskList":
      return editor.isActive("taskList")
    default:
      return false
  }
}

/** @aiusage Perform the guarded list command on the supplied editor; observe its boolean result and the existing failure subscription. */
// oxlint-disable-next-line project/no-unused-module-exports -- Tiptap editor modules intentionally expose composable APIs.
export function toggleList({ editor, type, displayMessage }: {
  editor: Editor | null
  type: ListType
  displayMessage?: string
}): boolean {
  if (!editor || !editor.isEditable) {
    return false
  }
  if (!canToggleList(editor, type)) {
    return false
  }

  return runTiptapCommand({
    id: "toggle-list",
    message: "Could not change the list",
    displayMessage,
    command: () =>
      withNormalizedBlockSelection({
        editor,
        toggle: (chain) => {
          if (editor.isActive(type)) {
            // Unwrap list
            chain
              .liftListItem("listItem")
              .lift("bulletList")
              .lift("orderedList")
              .lift("taskList")
              .run()

            return true
          }

          // Wrap in specific list type
          const toggleMap: Record<ListType, () => typeof chain> = {
            bulletList: () => chain.toggleBulletList(),
            orderedList: () => chain.toggleOrderedList(),
            taskList: () => chain.toggleList("taskList", "taskItem"),
          }

          const toggle = toggleMap[type]
          if (!toggle) {
            return false
          }

          return toggle().run()
        },
      }),
  })
}
