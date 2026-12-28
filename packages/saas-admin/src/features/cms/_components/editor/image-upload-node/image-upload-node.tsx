/** @aiPurpose Upload or select images and replace the editable upload node after safe completion. */
"use client"

import { createRandomId } from "@xsaas/saas-server/runtime/utils/random-token.ts";
import { Alert, Button, Modal, Progress, Space, Typography, Upload } from "antd";
import { useEffect, useRef, useState } from "react";
import { NodeViewWrapper, type NodeViewProps } from "@tiptap/react";
import { UploadIcon as CloudUpload, UndoIcon as RotateCcw, CloseIcon as X } from "@xsaas/ui/assets/families/icons/actions.ts";
import { useMessages } from "@xsaas/i18n/client.ts";
import { clientAdminEditorMessages } from "@xsaas/app/generated/i18n/messages.ts";
import { useTiptapEditor } from "@xsaas/ui/editor/utilities/use-tiptap-editor.ts";
import { runTiptapCommand } from "@xsaas/ui/editor/utilities/errors.ts";
import { focusNextNode, isValidPosition } from "@xsaas/ui/editor/utilities/editor-utils.ts";
import { MediaLibraryPicker } from "./media-library-picker";
import { getImageUploadInsertion, type ImageUploadFile as FileItem } from "./image-upload-result";
import { createImageUploadError, getImageUploadErrorCode } from "./image-upload-error";
import "./image-upload-node.scss"

/** @aiPurpose Provide ImageUploadNode through native Ant Design controls. @aiUsage Render inside the admin provider and the relevant editor context. */
export function ImageUploadNode(props: NodeViewProps) {
  const t = useMessages(clientAdminEditorMessages)
  const { editor } = useTiptapEditor(props.editor)
  const [fileItems, setFileItems] = useState<FileItem[]>([])
  const [libraryOpen, setLibraryOpen] = useState(false)
  const [failure, setFailure] = useState<string | null>(null)
  const controllers = useRef(new Map<string, AbortController>())
  const removedIds = useRef(new Set<string>())
  const uploading = useRef(false)
  const mounted = useRef(true)
  const extension = props.extension
  const { accept, limit, maxSize } = props.node.attrs
  const disabled = !editor?.isEditable
  const busy = fileItems.some((item) => item.status === "uploading")

  useEffect(() => {
    mounted.current = true
    const activeControllers = controllers.current
    return () => {
      mounted.current = false
      for (const controller of activeControllers.values()) {
        controller.abort()
      }
      activeControllers.clear()
    }
  }, [])

  function removeFile(id: string) {
    removedIds.current.add(id)
    controllers.current.get(id)?.abort()
    controllers.current.delete(id)
    setFileItems((items) => items.filter((item) => item.id !== id))
  }

  function insertUploaded(items: FileItem[]) {
    const { nodes, completedIds, keepUploadNode } = getImageUploadInsertion({ items, removedIds: removedIds.current, nodeType: extension.options.type })
    const pos = props.getPos()
    if (!editor?.isEditable || !isValidPosition(pos) || nodes.length === 0) {
      return
    }
    const success = runTiptapCommand({
      id: "image-insert", message: "Could not insert the image", displayMessage: t.errorImage(),
      command: () => {
        const chain = editor.chain().focus()
        if (!keepUploadNode) {
          chain.deleteRange({ from: pos, to: pos + props.node.nodeSize })
        }
        const inserted = chain.insertContentAt(pos, nodes).run()
        if (inserted && !keepUploadNode) {
          focusNextNode(editor)
        }
        return inserted
      },
    })
    if (success && mounted.current) {
      setFileItems((current) => current.filter((item) => !completedIds.has(item.id)))
    }
  }

  async function handleUpload(files: File[]) {
    if (!editor?.isEditable || uploading.current) {
      return
    }
    if (!files.length || files.length > limit) {
      const description = files.length ? t.errorFileLimit({ count: limit }) : t.errorNoFiles()
      setFailure(description)
      extension.options.onError?.(new Error(files.length ? "Image file limit exceeded" : "No image files to upload"), description)
      return
    }
    uploading.current = true
    removedIds.current.clear()
    setFailure(null)
    const retained = fileItems.filter((item) => item.status === "success")
    const pending: FileItem[] = files.map((file) => ({ id: createRandomId(), file, progress: 0, status: "uploading" }))
    setFileItems([...retained, ...pending])
    const results = await Promise.all(pending.map(async (item): Promise<FileItem | null> => {
      const controller = new AbortController()
      controllers.current.set(item.id, controller)
      try {
        if (item.file.size > maxSize) {
          throw createImageUploadError("file-size")
        }
        if (!item.file.type.startsWith("image/")) {
          throw createImageUploadError("file-type")
        }
        const url = await extension.options.upload(item.file, ({ progress }: { progress: number }) => {
          if (mounted.current && !controller.signal.aborted) {
            setFileItems((items) => items.map((current) => current.id === item.id ? { ...current, progress } : current))
          }
        }, controller.signal)
        if (!url) {
          throw createImageUploadError("upload")
        }
        if (!mounted.current || controller.signal.aborted) {
          return null
        }
        const completed: FileItem = { ...item, status: "success", progress: 100, url }
        setFileItems((items) => items.map((current) => current.id === item.id ? completed : current))
        extension.options.onSuccess?.(url)
        return completed
      } catch (error) {
        if (!mounted.current || controller.signal.aborted) {
          return null
        }
        const description = describeUploadError(error)
        const failed: FileItem = { ...item, status: "error", progress: 0 }
        setFileItems((items) => items.map((current) => current.id === item.id ? failed : current))
        setFailure(description)
        extension.options.onError?.(error instanceof Error ? error : new Error("Image upload failed"), description)
        return failed
      } finally {
        controllers.current.delete(item.id)
      }
    }))
    uploading.current = false
    if (mounted.current) {
      insertUploaded([...retained, ...results.filter((item): item is FileItem => item !== null)])
    }
  }

  function describeUploadError(error: unknown): string {
    const code = getImageUploadErrorCode(error)
    return code === "file-size" ? t.errorFileSize({ size: maxSize / 1024 / 1024 })
      : code === "file-type" ? t.errorFileType() : t.errorUpload()
  }

  function handleSelectFromLibrary(url: string, alt?: string, width?: number, height?: number) {
    const pos = props.getPos()
    if (!editor?.isEditable || !isValidPosition(pos)) {
      return
    }
    const success = runTiptapCommand({
      id: "image-insert", message: "Could not insert the image", displayMessage: t.errorImage(),
      command: () => {
        const inserted = editor.chain().focus().deleteRange({ from: pos, to: pos + props.node.nodeSize }).insertContentAt(pos, {
          type: extension.options.type,
          attrs: { src: url, alt: alt || t.selectedImage(), title: alt || t.selectedImage(), ...(width && { width }), ...(height && { height }) },
        }).run()
        if (inserted) {
          focusNextNode(editor)
        }
        return inserted
      },
    })
    if (success) {
      setLibraryOpen(false)
    }
  }

  return (
    <NodeViewWrapper className="tiptap-image-upload" contentEditable={false}>
      <Space direction="vertical" style={{ width: "100%" }}>
        {failure && <Alert type="error" showIcon message={failure} />}
        <Upload.Dragger accept={accept} multiple={limit > 1} disabled={disabled || busy || fileItems.length > 0}
          showUploadList={false} aria-label={t.clickToUpload()}
          beforeUpload={(file, files) => {
            if (file.uid === files[0]?.uid) {
              void handleUpload(files)
            }
            return Upload.LIST_IGNORE
          }}>
          <CloudUpload aria-hidden size={28} />
          <Typography.Paragraph>{t.dropToUpload.rich({ em: (chunks) => <strong>{chunks}</strong> })}</Typography.Paragraph>
          <Typography.Text type="secondary">{t.uploadLimits({ count: limit, size: maxSize / 1024 / 1024 })}</Typography.Text>
        </Upload.Dragger>
        <Button htmlType="button" disabled={disabled || busy || fileItems.length > 0} onClick={() => setLibraryOpen(true)}>{t.chooseLibrary()}</Button>
        {fileItems.map((item) => <div key={item.id} className="tiptap-upload-file">
          <Typography.Text ellipsis title={item.file.name}>{item.file.name}</Typography.Text>
          <Progress aria-label={item.file.name} percent={item.progress} status={item.status === "error" ? "exception" : item.status === "success" ? "success" : "active"} />
          <Button htmlType="button" size="small" disabled={disabled} aria-label={t.removeFile()} title={t.removeFile()}
            onClick={() => removeFile(item.id)} icon={<X size={14} />} />
        </div>)}
        {fileItems.length > 0 && <Space wrap>
          <Button htmlType="button" disabled={disabled} onClick={() => {
            for (const item of fileItems) {
              removeFile(item.id)
            }
            setFailure(null)
          }}>{t.clearAll()}</Button>
          {!busy && fileItems.some((item) => item.status === "error") && <Button htmlType="button" disabled={disabled}
            icon={<RotateCcw size={14} />} onClick={() => void handleUpload(fileItems.filter((item) => item.status === "error").map((item) => item.file))}>{t.retryUpload()}</Button>}
          {!busy && fileItems.some((item) => item.status === "success") && <Button htmlType="button" disabled={disabled} onClick={() => insertUploaded(fileItems)}>{t.insertUploaded()}</Button>}
        </Space>}
      </Space>
      <Modal open={libraryOpen} title={t.mediaLibrary()} footer={null} width={760} destroyOnHidden
        onCancel={() => setLibraryOpen(false)}>
        <MediaLibraryPicker onSelect={handleSelectFromLibrary} onCancel={() => setLibraryOpen(false)} />
      </Modal>
    </NodeViewWrapper>
  )
}
