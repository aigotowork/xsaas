/** @aiPurpose Connect code block language selector to the existing editor capabilities. */
"use client"


import { useEditorMessages } from "@xsaas/ui/editor/messages.tsx"
import { runTiptapCommand } from "@xsaas/ui/editor/utilities/errors.ts"

import { useCallback, useEffect, useState } from "react"
import type { Editor } from "@tiptap/react"
import { useTiptapEditor } from "@xsaas/ui/editor/utilities/use-tiptap-editor.ts"
import { Select } from "antd"

const COMMON_LANGUAGES = [
  { value: "plaintext", label: "Plain Text" },
  { value: "js", label: "JavaScript" },
  { value: "ts", label: "TypeScript" },
  { value: "jsx", label: "JSX" },
  { value: "tsx", label: "TSX" },
  { value: "json", label: "JSON" },
  { value: "bash", label: "Bash" },
  { value: "shell", label: "Shell" },
  { value: "css", label: "CSS" },
  { value: "html", label: "HTML" },
  { value: "xml", label: "XML" },
  { value: "yaml", label: "YAML" },
  { value: "sql", label: "SQL" },
  { value: "docker", label: "Docker" },
  { value: "markdown", label: "Markdown" },
  { value: "python", label: "Python" },
]

const LANGUAGE_ALIASES: Record<string, string> = {
  javascript: "js",
  typescript: "ts",
  dockerfile: "docker",
  yml: "yaml",
}

// oxlint-disable-next-line project/no-unused-module-exports -- Tiptap editor modules intentionally expose composable APIs.
export interface CodeBlockLanguageSelectorProps {
  editor?: Editor | null
}

/** @aiPurpose Provide CodeBlockLanguageSelector through native Ant Design controls. @aiUsage Render inside the admin provider and the relevant editor context. */
export function CodeBlockLanguageSelector({
  editor: providedEditor,
}: CodeBlockLanguageSelectorProps) {
  const t = useEditorMessages()
  const { editor } = useTiptapEditor(providedEditor)
  const [currentLanguage, setCurrentLanguage] = useState<string>("plaintext")

  const isInCodeBlock = editor?.isActive("codeBlock") ?? false

  useEffect(() => {
    if (!editor || !isInCodeBlock) {
      setCurrentLanguage("plaintext")
      return
    }

    const handleUpdate = () => {
      const { $from } = editor.state.selection

      // Traverse up the tree to find the code block
      for (let depth = $from.depth; depth > 0; depth--) {
        const node = $from.node(depth)

        if (node.type.name === "codeBlock") {
          const attrs = node.attrs as { language?: string | null }
          const language = attrs?.language

          // Only update if we have a valid language, otherwise keep current or default to plaintext
          if (language !== null && language !== undefined && language !== "") {
            setCurrentLanguage(language)
          } else {
            setCurrentLanguage("plaintext")
          }
          return
        }
      }

      // If no code block found in parents, default to plaintext
      setCurrentLanguage("plaintext")
    }

    handleUpdate()
    editor.on("selectionUpdate", handleUpdate)
    editor.on("transaction", handleUpdate)

    return () => {
      editor.off("selectionUpdate", handleUpdate)
      editor.off("transaction", handleUpdate)
    }
  }, [editor, isInCodeBlock])

  const handleLanguageChange = useCallback(
    (language: string) => {
      // Prevent setting empty or invalid language
      if (!language || language.trim() === "") {
        return;
      }

      if (!editor) {
        return
      }

      if (runTiptapCommand({
        id: "set-code-language",
        message: "Could not change the code language",
        displayMessage: t.errorCodeLanguage(),
        command: () => editor.chain().focus().updateAttributes("codeBlock", { language }).run(),
      })) {
        setCurrentLanguage(language)
      }
    },
    [editor, t.format]
  )

  // Don't show the selector if we're not in a code block
  if (!isInCodeBlock) {
    return null
  }

  // Ensure the current language is valid, otherwise use plaintext
  const normalizedLanguage = LANGUAGE_ALIASES[currentLanguage] ?? currentLanguage
  const validLanguage = COMMON_LANGUAGES.some(lang => lang.value === normalizedLanguage)
    ? normalizedLanguage
    : "plaintext"

  return (
    <Select value={validLanguage} onChange={handleLanguageChange} size="small" style={{ width: 180 }}
      aria-label={t.selectLanguage()} disabled={!editor?.isEditable}
      options={COMMON_LANGUAGES.map((language) => ({ value: language.value, label: language.value === "plaintext" ? t.plainText() : language.label }))} />
  )
}
