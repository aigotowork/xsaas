import { reportTiptapError, runTiptapCommand } from "@xsaas/ui/editor/utilities/errors.ts"
import { Extension } from '@tiptap/core'
import { Plugin, PluginKey } from '@tiptap/pm/state'

function looksLikeMarkdown(text: string): boolean {
  if (!text) {
    return false
  }

  return (
    /^#{1,6}\s/.test(text) ||
    /\*\*[^*]+\*\*/.test(text) ||
    /\[[^\]]+\]\([^)]+\)/.test(text) ||
    /^[-*+]\s/m.test(text) ||
    /^\d+\.\s/m.test(text) ||
    /^>\s/m.test(text) ||
    /```[\s\S]*?```/.test(text) ||
    /`[^`]+`/.test(text) ||
    /~~[^~]+~~/.test(text) ||
    /^---$/m.test(text) ||
    /!\[[^\]]*\]\([^)]+\)/.test(text)
  )
}

/** @aiusage Register PasteMarkdown alongside TipTap Markdown support; provide localized errorMessage and preserve normal paste fallback. */
export const PasteMarkdown = Extension.create<{ errorMessage?: string }>({
  name: 'pasteMarkdown',

  addOptions() {
    return { errorMessage: undefined }
  },

  addProseMirrorPlugins() {
    return [
      new Plugin({
        key: new PluginKey('pasteMarkdown'),
        props: {
          handlePaste: (view, event) => {
            const text = event.clipboardData?.getData('text/plain')

            if (!text || !looksLikeMarkdown(text)) {
              return false
            }

            try {
              const editor = this.editor

              if (editor?.markdown?.parse) {
                const json = editor.markdown.parse(text)
                return runTiptapCommand({
                  id: "markdown-paste",
                  message: "Could not paste Markdown", displayMessage: this.options.errorMessage,
                  command: () => editor.commands.insertContent(json),
                })
              }
            } catch (error) {
              reportTiptapError({ id: "markdown-paste", message: "Could not paste Markdown", displayMessage: this.options.errorMessage, error })
            }

            return false
          },
        },
      }),
    ]
  },
})
