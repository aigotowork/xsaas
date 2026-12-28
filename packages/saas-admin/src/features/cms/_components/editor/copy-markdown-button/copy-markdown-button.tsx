/** @aiPurpose Connect copy markdown button to the existing editor capabilities. */
"use client"
import { clientAdminEditorMessages } from "@xsaas/app/generated/i18n/messages.ts";

import { App, Button } from "antd";
import { renderToMarkdown } from "@tiptap/static-renderer/pm/markdown";
import { useMessages } from "@xsaas/i18n/client.ts";
import { useAdminCopy } from "@xsaas/saas-admin/features/_components/console/use-admin-copy.ts";
import { CopyIcon, CheckIcon } from "@xsaas/ui/assets/families/editor/commands.ts";

import { useTiptapEditor } from "@xsaas/ui/editor/utilities/use-tiptap-editor.ts";

/** @aiPurpose Provide CopyMarkdownButton through native Ant Design controls. @aiUsage Render inside the admin provider and the relevant editor context. */
export function CopyMarkdownButton() {
  const t = useMessages(clientAdminEditorMessages)
  const { message } = App.useApp()
  const { copy, hasCopied } = useAdminCopy()
  const { editor } = useTiptapEditor()

  async function handleCopyMarkdown() {
    if (!editor) {
      return
    }
    try {
      // The static renderer expands root extensions; an already flattened list repeats StarterKit children.
      const markdown = renderToMarkdown({ extensions: editor.extensionManager.baseExtensions, content: editor.getJSON() })
      await copy({ value: markdown })
    } catch (error) {
      console.error("Could not copy Markdown", error)
      void message.error(t.errorCopyMarkdown())
    }
  }

  const Icon = hasCopied ? CheckIcon : CopyIcon
  return <Button htmlType="button" type="text" size="small" onClick={() => void handleCopyMarkdown()} disabled={!editor}
    title={t.copyMarkdown()} aria-label={t.copyMarkdown()} icon={<Icon className="tiptap-button-icon" />} />
}
