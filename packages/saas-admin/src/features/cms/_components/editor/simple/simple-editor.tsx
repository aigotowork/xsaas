/** @aiPurpose Compose CMS formatting, content and failure feedback around the existing TipTap editor. */
"use client"
import { clientAdminEditorMessages } from "@xsaas/app/generated/i18n/messages.ts";

import { EditorMessagesProvider } from "@xsaas/ui/editor/messages.tsx";
import { useMessages } from "@xsaas/i18n/client.ts";
import { useEffect, useMemo, useRef, useState } from "react";
import { Alert, App, Divider, Space, theme } from "antd";
import { reportTiptapError, subscribeToTiptapErrors, type TiptapErrorNotice } from "@xsaas/ui/editor/utilities/errors.ts";
import type { Content } from "@tiptap/core";
import { EditorContent, EditorContext, useEditor } from "@tiptap/react";

// --- Tiptap Core Extensions ---
import { Selection } from "@tiptap/extensions";
import { Markdown } from "@tiptap/markdown";

// --- Tiptap Node ---
import { ImageUploadNode } from "@xsaas/saas-admin/features/cms/_components/editor/image-upload-node/image-upload-node-extension.ts";
import { AlertBlockEditorExtension } from "@xsaas/ui/editor/nodes/alert-block/alert-block-editor-extension.tsx";
import "@xsaas/ui/editor/nodes/blockquote-node/blockquote-node.scss"
import "@xsaas/ui/editor/nodes/code-block-node/code-block-node.scss"
import "@xsaas/ui/styles/content/code-highlighting.styles.scss"
import "@xsaas/ui/editor/nodes/horizontal-rule-node/horizontal-rule-node.scss"
import "@xsaas/ui/editor/nodes/list-node/list-node.scss"
import "@xsaas/ui/editor/nodes/image-node/image-node.scss"
import "@xsaas/ui/editor/nodes/heading-node/heading-node.scss"
import "@xsaas/ui/editor/nodes/paragraph-node/paragraph-node.scss"
import "@xsaas/ui/editor/nodes/table-node/table-node.scss"

// --- Tiptap Extension ---
import { PasteMarkdown } from "@xsaas/ui/editor/extensions/markdown-paste-extension.ts";

// --- Tiptap UI ---
import { HeadingDropdownMenu } from "@xsaas/ui/editor/controls/structure/heading-dropdown-menu/index.tsx";
import { ImageUploadButton } from "@xsaas/ui/editor/controls/media/image-upload-button/index.tsx";
import { ListDropdownMenu } from "@xsaas/ui/editor/controls/structure/list-dropdown-menu/index.tsx";
import { BlockquoteButton } from "@xsaas/ui/editor/controls/structure/blockquote-button/index.tsx";
import { CodeBlockButton, CodeBlockLanguageSelector } from "@xsaas/ui/editor/controls/structure/code-block-button/index.tsx";
import { HorizontalRuleButton } from "@xsaas/ui/editor/controls/structure/horizontal-rule-button/index.tsx";
import { AlertBlockButton, AlertBlockVariantSelector } from "@xsaas/ui/editor/controls/structure/alert-block-button/index.tsx";
import { TableButton } from "@xsaas/ui/editor/controls/table/table-button/index.tsx";
import { TableDropdownMenu } from "@xsaas/ui/editor/controls/table/table-dropdown-menu/index.tsx";
import { ColorHighlightPopover } from "@xsaas/ui/editor/controls/formatting/color-highlight-popover/index.tsx";
import { LinkPopover } from "@xsaas/ui/editor/controls/formatting/link-popover/index.tsx";
import { MarkButton } from "@xsaas/ui/editor/controls/formatting/mark-button/index.tsx";
import { TextAlignButton } from "@xsaas/ui/editor/controls/formatting/text-align-button/index.tsx";
import { UndoRedoButton } from "@xsaas/ui/editor/controls/history/undo-redo-button/index.tsx";
import { CopyMarkdownButton } from "@xsaas/saas-admin/features/cms/_components/editor/copy-markdown-button/index.ts";

// --- Hooks ---
import { useCursorVisibility } from "@xsaas/saas-client/hooks/viewport/use-cursor-visibility.ts";

// --- Lib ---
import { handleImageUpload } from "@xsaas/saas-admin/features/cms/_components/editor/image-upload.ts";
import { CMS_IMAGE_MAX_FILE_SIZE } from "@xsaas/app/config/constants.ts";
import { getTiptapBaseExtensions } from "@xsaas/ui/editor/tiptap-base-extensions.ts";
import { syncEditorContentFromProps } from "./simple-editor-content-sync";
import { toEditableTiptapDoc } from "@xsaas/ui/editor/utilities/content.ts";

// --- Styles ---
import "@xsaas/saas-admin/features/cms/_components/editor/simple/simple-editor.scss"

const CONTENT_ERROR_MESSAGE = "Could not load the editor content"

/** @aiPurpose Edit CMS content with the existing TipTap document and commands. @aiUsage Pass content/onChange/editable/collection from the CMS form. @aiBehavior User transactions emit onChange; controlled content and editability synchronization preserve the caller's dirty baseline. */
export function SimpleEditor({ content, onChange, editable = true, collection = "default" }: SimpleEditorProps) {
  const t = useMessages(clientAdminEditorMessages)
  const { message } = App.useApp()
  const { token } = theme.useToken()
  const [failure, setFailure] = useState<TiptapErrorNotice | null>(null)

  useEffect(() => subscribeToTiptapErrors((notice) => {
    setFailure(notice)
    void message.error({ key: notice.id, content: notice.message })
  }), [message])
  const toolbarRef = useRef<HTMLDivElement>(null)
  const lastSyncedContentKeyRef = useRef<string | null>(null)
  const editorContent = useMemo(() => toEditableTiptapDoc(content), [content])

  const editor = useEditor({
    immediatelyRender: false,
    enableContentCheck: true,
    onContentError: ({ error }) => {
      reportTiptapError({ id: "editor-content", message: CONTENT_ERROR_MESSAGE, displayMessage: t.errorContent(), error })
    },
    editable,
    editorProps: {
      attributes: {
        autocomplete: "off",
        autocorrect: "off",
        autocapitalize: "off",
        "aria-label": t.contentArea(),
        class: "simple-editor",
      },
    },
    extensions: [
      ...getTiptapBaseExtensions({
        alertBlockExtension: AlertBlockEditorExtension,
        starterKitConfig: {
          link: {
            openOnClick: false,
            enableClickSelection: true,
          },
        },
      }),
      Selection,
      Markdown,
      PasteMarkdown.configure({ errorMessage: t.errorPasteMarkdown() }),
      ImageUploadNode.configure({
        accept: "image/*",
        maxSize: CMS_IMAGE_MAX_FILE_SIZE,
        limit: 3,
        onError: (error, displayDescription) => reportTiptapError({ id: "image-upload-failed", message: "Image upload failed", displayMessage: t.errorUpload(), displayDescription, error }),
        upload: (file, onProgress, abortSignal) =>
          handleImageUpload(file, collection, onProgress, abortSignal),
      }),
    ],
    content: editorContent,
    onUpdate: ({ editor }) => {
      if (onChange) {
        onChange(editor.getJSON())
      }
    },
  })

  useEffect(() => {
    if (!editor) {
      return
    }

    try {
      lastSyncedContentKeyRef.current = syncEditorContentFromProps({
        getEditorContent: () => editor.getJSON(),
        setEditorContent: (nextContent) => {
          editor.commands.setContent(nextContent as Content, { emitUpdate: false })
        },
        content: editorContent,
        lastSyncedContentKey: lastSyncedContentKeyRef.current,
      })
    } catch (error) {
      reportTiptapError({ id: "editor-content", message: CONTENT_ERROR_MESSAGE, displayMessage: t.errorContent(), error })
    }
  }, [editor, editorContent, t.format])

  useCursorVisibility({
    editor,
    overlayHeight: toolbarRef.current?.getBoundingClientRect().height ?? 0,
  })

  useEffect(() => {
    if (editor && editor.isEditable !== editable) {
      editor.setEditable(editable, false)
    }
  }, [editor, editable])

  const editorContextValue = useMemo(() => ({ editor }), [editor])

  return (
    <EditorMessagesProvider messages={t}><div className="simple-editor-wrapper" style={{ background: token.colorBgContainer, color: token.colorText, borderColor: token.colorBorder, borderRadius: token.borderRadius }}>
      <EditorContext.Provider value={editorContextValue}>
        {failure && <Alert type="error" showIcon message={failure.message} description={failure.description}
          closable onClose={() => setFailure(null)} />}
        {editable && <div ref={toolbarRef} className="simple-editor-toolbar" role="group" aria-label={t.toolbar()}
          style={{ background: token.colorBgContainer, borderColor: token.colorBorderSecondary }}>
          <MainToolbarContent />
        </div>}

        <EditorContent
          editor={editor}
          role="presentation"
          className="simple-editor-content"
        />
      </EditorContext.Provider>
    </div></EditorMessagesProvider>
  )
}

function MainToolbarContent() {
  const t = useMessages(clientAdminEditorMessages)
  return (
    <Space wrap size="small">
      <Space.Compact><UndoRedoButton action="undo" /><UndoRedoButton action="redo" /></Space.Compact>
      <Divider type="vertical" />
      <Space wrap size="small">
        <HeadingDropdownMenu levels={[1, 2, 3, 4]} />
        <ListDropdownMenu />
        <BlockquoteButton /><AlertBlockButton /><AlertBlockVariantSelector />
        <CodeBlockButton /><CodeBlockLanguageSelector /><HorizontalRuleButton />
      </Space>
      <Divider type="vertical" />
      <Space wrap size="small">
        <MarkButton type="bold" /><MarkButton type="italic" /><MarkButton type="strike" />
        <MarkButton type="code" /><MarkButton type="underline" /><ColorHighlightPopover /><LinkPopover />
        <MarkButton type="superscript" /><MarkButton type="subscript" />
      </Space>
      <Divider type="vertical" />
      <Space.Compact>
        <TextAlignButton align="left" /><TextAlignButton align="center" />
        <TextAlignButton align="right" /><TextAlignButton align="justify" />
      </Space.Compact>
      <Divider type="vertical" />
      <Space wrap size="small"><ImageUploadButton text={t.addImage()} /><TableButton /><TableDropdownMenu /><CopyMarkdownButton /></Space>
    </Space>
  )
}

interface SimpleEditorProps {
  content?: unknown
  onChange?: (content: unknown) => void
  editable?: boolean
  collection?: string
}
