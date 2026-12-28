import type { JSONContent } from "@tiptap/core";

/** @aiPurpose Select uploaded images without losing filename identity or failed uploads. @aiUsage Apply this result after the bounded upload batch settles or when retrying insertion. */
export function getImageUploadInsertion({ items, removedIds, nodeType }: ImageUploadInsertionOptions) {
  const remaining = items.filter((item) => !removedIds.has(item.id))
  const completed = remaining.filter((item) => item.status === "success" && item.url)
  const nodes: JSONContent[] = completed.map((item) => {
    const name = item.file.name.replace(/\.[^/.]+$/, "")
    return { type: nodeType, attrs: { src: item.url, alt: name, title: name } }
  })
  return {
    nodes,
    completedIds: new Set(completed.map((item) => item.id)),
    keepUploadNode: remaining.some((item) => item.status !== "success"),
  }
}

export interface ImageUploadFile {
  id: string
  file: File
  progress: number
  status: "uploading" | "success" | "error"
  url?: string
}

interface ImageUploadInsertionOptions {
  items: ImageUploadFile[]
  removedIds: ReadonlySet<string>
  nodeType: string
}
