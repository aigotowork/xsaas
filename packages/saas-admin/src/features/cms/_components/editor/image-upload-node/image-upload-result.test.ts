/** @aiPurpose Regress partial uploads, cancellation and safe placeholder replacement. */
import { describe, expect, test } from "vitest";
import { getImageUploadInsertion, type ImageUploadFile } from "./image-upload-result";

describe("image upload completion", () => {
  test("retains the successful file's own filename after another upload fails", () => {
    const result = getImageUploadInsertion({
      items: [
        uploadItem({ id: "failed", name: "first.png", status: "error" }),
        uploadItem({ id: "done", name: "second.photo.webp", status: "success", url: "/uploaded/second" }),
      ],
      removedIds: new Set(), nodeType: "image",
    })
    expect(result.nodes).toEqual([{ type: "image", attrs: { src: "/uploaded/second", alt: "second.photo", title: "second.photo" } }])
    expect(result.completedIds).toEqual(new Set(["done"]))
    expect(result.keepUploadNode).toBe(true)
  })

  test("removes the placeholder when every remaining upload succeeded", () => {
    const result = getImageUploadInsertion({
      items: [uploadItem({ id: "done", name: "image.png", status: "success", url: "/uploaded/image" })],
      removedIds: new Set(), nodeType: "image",
    })
    expect(result.nodes).toHaveLength(1)
    expect(result.keepUploadNode).toBe(false)
  })

  test("never inserts a completed file removed while another file was still uploading", () => {
    const result = getImageUploadInsertion({
      items: [
        uploadItem({ id: "removed", name: "removed.png", status: "success", url: "/uploaded/removed" }),
        uploadItem({ id: "done", name: "retained.png", status: "success", url: "/uploaded/retained" }),
      ],
      removedIds: new Set(["removed"]), nodeType: "image",
    })
    expect(result.nodes).toEqual([{ type: "image", attrs: { src: "/uploaded/retained", alt: "retained", title: "retained" } }])
    expect(result.completedIds.has("removed")).toBe(false)
    expect(result.keepUploadNode).toBe(false)
  })

  test("keeps failed uploads available for retry without generating an invalid image", () => {
    const result = getImageUploadInsertion({
      items: [uploadItem({ id: "failed", name: "retry.png", status: "error" })],
      removedIds: new Set(), nodeType: "image",
    })
    expect(result.nodes).toEqual([])
    expect(result.completedIds.size).toBe(0)
    expect(result.keepUploadNode).toBe(true)
  })
})

function uploadItem({ id, name, status, url }: { id: string; name: string; status: ImageUploadFile["status"]; url?: string }): ImageUploadFile {
  return { id, file: new File(["image"], name, { type: "image/png" }), status, progress: status === "success" ? 100 : 0, url }
}
