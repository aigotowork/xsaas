"use client"


import { useEditorMessages } from "@xsaas/ui/editor/messages.tsx"
import { runTiptapCommand } from "@xsaas/ui/editor/utilities/errors.ts"

import { useCallback, useEffect, useState } from "react"
import { useHotkeys } from "react-hotkeys-hook"
import { type Editor } from "@tiptap/react"

// --- Hooks ---
import { useTiptapEditor } from "@xsaas/ui/editor/utilities/use-tiptap-editor.ts"
import { useIsBreakpoint } from "@xsaas/ui/hooks/viewport/use-is-breakpoint.ts"

// --- Lib ---
import { isExtensionAvailable } from "@xsaas/ui/editor/utilities/editor-utils.ts"

// --- Icons ---
import { ImagePlusIcon } from "@xsaas/ui/assets/families/editor/content.ts";

/** @aiusage Use the declared image upload shortcut mapping for display or hotkey binding; format platform symbols with parseShortcutKeys. */
export const IMAGE_UPLOAD_SHORTCUT_KEY = "mod+shift+i"

export interface UseImageUploadConfig {
  editor?: Editor | null
  hideWhenUnavailable?: boolean
  onInserted?: () => void
}

/** @aiusage Check whether the supplied editor/selection supports the image upload operation before enabling its action; this predicate does not perform the edit. */
// oxlint-disable-next-line project/no-unused-module-exports -- Tiptap editor modules intentionally expose composable APIs.
export function canInsertImage(editor: Editor | null): boolean {
  if (!editor || !editor.isEditable) {
    return false
  }
  if (!isExtensionAvailable(editor, "imageUpload")) {
    return false
  }

  return editor.can().insertContent({ type: "imageUpload" })
}

/** @aiusage Read whether the requested image upload state is active on the supplied editor; active state is distinct from command availability. */
// oxlint-disable-next-line project/no-unused-module-exports -- Tiptap editor modules intentionally expose composable APIs.
export function isImageActive(editor: Editor | null): boolean {
  if (!editor || !editor.isEditable) {
    return false
  }
  return editor.isActive("imageUpload")
}

/** @aiusage Perform the guarded image upload command on the supplied editor; observe its boolean result and the existing failure subscription. */
// oxlint-disable-next-line project/no-unused-module-exports -- Tiptap editor modules intentionally expose composable APIs.
export function insertImage({ editor, displayMessage }: {
  editor: Editor | null
  displayMessage?: string
}): boolean {
  if (!editor || !editor.isEditable) {
    return false
  }
  if (!canInsertImage(editor)) {
    return false
  }

  return runTiptapCommand({
    id: "insert-image",
    message: "Could not insert the image block",
    displayMessage,
    command: () => {
      return editor
        .chain()
        .focus()
        .insertContent({
          type: "imageUpload",
        })
        .run()
    },
  })
}

/** @aiusage Derive image upload control visibility from the editor and declared hide/availability options; visibility is distinct from enabled state. */
// oxlint-disable-next-line project/no-unused-module-exports -- Tiptap editor modules intentionally expose composable APIs.
export function shouldShowButton(props: {
  editor: Editor | null
  hideWhenUnavailable: boolean
}): boolean {
  const { editor, hideWhenUnavailable } = props

  if (!editor || !editor.isEditable) {
    return false
  }
  if (!isExtensionAvailable(editor, "imageUpload")) {
    return false
  }

  if (hideWhenUnavailable && !editor.isActive("code")) {
    return canInsertImage(editor)
  }

  return true
}

/** @aiusage Use useImageUpload to derive public command availability/state/callbacks from the supplied editor or EditorContext; register the matching extension. */
export function useImageUpload(config?: UseImageUploadConfig) {
  const t = useEditorMessages()
  const {
    editor: providedEditor,
    hideWhenUnavailable = false,
    onInserted,
  } = config || {}

  const { editor } = useTiptapEditor(providedEditor)
  const isMobile = useIsBreakpoint()
  const [isVisible, setIsVisible] = useState<boolean>(true)
  const canInsert = canInsertImage(editor)
  const isActive = isImageActive(editor)

  useEffect(() => {
    if (!editor) {
      return
    }

    const handleSelectionUpdate = () => {
      setIsVisible(shouldShowButton({ editor, hideWhenUnavailable }))
    }

    handleSelectionUpdate()

    editor.on("selectionUpdate", handleSelectionUpdate)

    return () => {
      editor.off("selectionUpdate", handleSelectionUpdate)
    }
  }, [editor, hideWhenUnavailable])

  const handleImage = useCallback(() => {
    if (!editor) {
      return false
    }

    const success = insertImage({ editor, displayMessage: t.errorImageBlock() })
    if (success) {
      onInserted?.()
    }
    return success
  }, [editor, onInserted, t.format])

  useHotkeys(
    IMAGE_UPLOAD_SHORTCUT_KEY,
    (event) => {
      event.preventDefault()
      handleImage()
    },
    {
      enabled: isVisible && canInsert,
      enableOnContentEditable: !isMobile,
      enableOnFormTags: true,
    }
  )

  return {
    isVisible,
    isActive,
    handleImage,
    canInsert,
    label: t.addImage(),
    shortcutKeys: IMAGE_UPLOAD_SHORTCUT_KEY,
    Icon: ImagePlusIcon,
  }
}
