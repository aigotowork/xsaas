"use client"

import { ReactNodeViewRenderer } from "@tiptap/react"

import { AlertBlockExtension } from "@xsaas/ui/editor/nodes/alert-block/alert-block-extension.ts"
import { AlertBlockNode } from "@xsaas/ui/editor/nodes/alert-block/alert-block-node.tsx"

/** @aiusage Register the React alert-block node view in a browser editor with the required providers. */
export const AlertBlockEditorExtension = AlertBlockExtension.extend({
  addNodeView() {
    return ReactNodeViewRenderer(AlertBlockNode)
  },
})
