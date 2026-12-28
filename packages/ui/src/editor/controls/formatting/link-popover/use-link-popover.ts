"use client"


import { useEditorMessages } from "@xsaas/ui/editor/messages.tsx"
import { reportTiptapError, runTiptapCommand } from "@xsaas/ui/editor/utilities/errors.ts"

import { useCallback, useEffect, useState } from "react"
import type { Editor } from "@tiptap/react"

// --- Hooks ---
import { useTiptapEditor } from "@xsaas/ui/editor/utilities/use-tiptap-editor.ts"

// --- Icons ---
import { LinkIcon } from "@xsaas/ui/assets/families/editor/content.ts";

// --- Lib ---
import {
  isMarkInSchema,
  isNodeTypeSelected,
  sanitizeUrl,
} from "@xsaas/ui/editor/utilities/editor-utils.ts"

export interface UseLinkPopoverConfig {
  editor?: Editor | null
  hideWhenUnavailable?: boolean
  onSetLink?: () => void
}

// oxlint-disable-next-line project/no-unused-module-exports -- Tiptap editor modules intentionally expose composable APIs.
export interface LinkHandlerProps {
  editor: Editor | null
  onSetLink?: () => void
}

/** @aiusage Check whether the supplied editor/selection supports the link popover operation before enabling its action; this predicate does not perform the edit. */
// oxlint-disable-next-line project/no-unused-module-exports -- Tiptap editor modules intentionally expose composable APIs.
export function canSetLink(editor: Editor | null): boolean {
  if (!editor || !editor.isEditable) {
    return false
  }

  // The third argument 'true' checks whether the current selection is inside an image caption, and prevents setting a link there
  // If the selection is inside an image caption, we can't set a link
  if (isNodeTypeSelected(editor, ["image"], true)) {
    return false
  }
  return editor.can().setMark("link")
}

/** @aiusage Read whether the requested link popover state is active on the supplied editor; active state is distinct from command availability. */
// oxlint-disable-next-line project/no-unused-module-exports -- Tiptap editor modules intentionally expose composable APIs.
export function isLinkActive(editor: Editor | null): boolean {
  if (!editor || !editor.isEditable) {
    return false
  }
  return editor.isActive("link")
}

/** @aiusage Derive link popover control visibility from the editor and declared hide/availability options; visibility is distinct from enabled state. */
// oxlint-disable-next-line project/no-unused-module-exports -- Tiptap editor modules intentionally expose composable APIs.
export function shouldShowLinkButton(props: {
  editor: Editor | null
  hideWhenUnavailable: boolean
}): boolean {
  const { editor, hideWhenUnavailable } = props

  const linkInSchema = isMarkInSchema("link", editor)

  if (!linkInSchema || !editor) {
    return false
  }

  if (hideWhenUnavailable && !editor.isActive("code")) {
    return canSetLink(editor)
  }

  return true
}

/** @aiusage Use useLinkHandler to derive public command availability/state/callbacks from the supplied editor or EditorContext; register the matching extension. */
// oxlint-disable-next-line project/no-unused-module-exports -- Tiptap editor modules intentionally expose composable APIs.
export function useLinkHandler(props: LinkHandlerProps) {
  const t = useEditorMessages()
  const { editor, onSetLink } = props
  const [url, setUrl] = useState<string | null>(null)

  useEffect(() => {
    if (!editor) {
      return
    }

    const { href } = editor.getAttributes("link")

    if (isLinkActive(editor) && url === null) {
      setUrl(href || "")
    }
  }, [editor, url])

  useEffect(() => {
    if (!editor) {
      return
    }

    const updateLinkState = () => {
      const { href } = editor.getAttributes("link")
      setUrl(href || "")
    }

    editor.on("selectionUpdate", updateLinkState)
    return () => {
      editor.off("selectionUpdate", updateLinkState)
    }
  }, [editor])

  const setLink = useCallback(() => {
    if (!url || !editor) {
      return
    }

    const success = runTiptapCommand({
      id: "set-link",
      message: "Could not set the link",
      displayMessage: t.errorLink(),
      command: () => {
        const { selection } = editor.state
        const isEmpty = selection.empty

        let chain = editor.chain().focus()

        chain = chain.extendMarkRange("link").setLink({ href: url })

        if (isEmpty) {
          chain = chain.insertContent({ type: "text", text: url })
        }

        return chain.run()
      },
    })
    if (!success) {
      return
    }

    setUrl(null)

    onSetLink?.()
  }, [editor, onSetLink, url, t.format])

  const removeLink = useCallback(() => {
    if (!editor) {
      return
    }
    const success = runTiptapCommand({
      id: "remove-link",
      message: "Could not remove the link",
      displayMessage: t.errorRemoveLink(),
      command: () => {
        return editor
          .chain()
          .focus()
          .extendMarkRange("link")
          .unsetLink()
          .setMeta("preventAutolink", true)
          .run()
      },
    })
    if (!success) {
      return
    }
    setUrl("")
  }, [editor, t.format])

  const openLink = useCallback(
    (target: string = "_blank", features: string = "noopener,noreferrer") => {
      if (!url) {
        return
      }

      const safeUrl = sanitizeUrl(url, window.location.href)
      if (safeUrl !== "#") {
        window.open(safeUrl, target, features)
      } else {
        reportTiptapError({ id: "open-link", message: "The link URL is invalid", displayMessage: t.errorInvalidLink() })
      }
    },
    [url, t.format]
  )

  return {
    url: url || "",
    setUrl,
    setLink,
    removeLink,
    openLink,
  }
}

/** @aiusage Use useLinkState to derive public command availability/state/callbacks from the supplied editor or EditorContext; register the matching extension. */
// oxlint-disable-next-line project/no-unused-module-exports -- Tiptap editor modules intentionally expose composable APIs.
export function useLinkState(props: {
  editor: Editor | null
  hideWhenUnavailable: boolean
}) {
  const { editor, hideWhenUnavailable = false } = props

  const canSet = canSetLink(editor)
  const isActive = isLinkActive(editor)

  const [isVisible, setIsVisible] = useState(true)

  useEffect(() => {
    if (!editor) {
      return
    }

    const handleSelectionUpdate = () => {
      setIsVisible(
        shouldShowLinkButton({
          editor,
          hideWhenUnavailable,
        })
      )
    }

    handleSelectionUpdate()

    editor.on("selectionUpdate", handleSelectionUpdate)

    return () => {
      editor.off("selectionUpdate", handleSelectionUpdate)
    }
  }, [editor, hideWhenUnavailable])

  return {
    isVisible,
    canSet,
    isActive,
  }
}

/** @aiusage Use useLinkPopover to derive public command availability/state/callbacks from the supplied editor or EditorContext; register the matching extension. */
export function useLinkPopover(config?: UseLinkPopoverConfig) {
  const t = useEditorMessages()
  const {
    editor: providedEditor,
    hideWhenUnavailable = false,
    onSetLink,
  } = config || {}

  const { editor } = useTiptapEditor(providedEditor)

  const { isVisible, canSet, isActive } = useLinkState({
    editor,
    hideWhenUnavailable,
  })

  const linkHandler = useLinkHandler({
    editor,
    onSetLink,
  })

  return {
    isVisible,
    canSet,
    isActive,
    label: t.link(),
    Icon: LinkIcon,
    ...linkHandler,
  }
}
