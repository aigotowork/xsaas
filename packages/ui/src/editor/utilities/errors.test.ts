/** @aiPurpose Regress localized editor failures, stable notification identity and listener cleanup. */
import type { Editor } from "@tiptap/react"
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest"
import { reportTiptapError, runTiptapCommand, subscribeToTiptapErrors } from "./errors"
import { insertTable } from "@xsaas/ui/editor/controls/table/table-button/use-table.ts"

const listener = vi.fn()
let unsubscribe: () => void
vi.mock("@xsaas/ui/editor/utilities/editor-utils.ts", () => ({ isNodeInSchema: () => true }))

beforeEach(() => {
  vi.clearAllMocks()
  unsubscribe = subscribeToTiptapErrors(listener)
  vi.spyOn(console, "error").mockImplementation(() => {})
})

afterEach(() => {
  unsubscribe()
  vi.restoreAllMocks()
})

describe("Tiptap error notifications", () => {
  test("localizes presentation while retaining the diagnostic message and error", () => {
    const error = new Error("Diagnostic detail");

    runTiptapCommand({
      id: "localized-command",
      message: "Command failed",
      displayMessage: "本地化错误",
      command: () => {
        throw error
      },
    });

    expect(listener).toHaveBeenCalledWith({
      message: "本地化错误",
      id: "tiptap:localized-command",
      description: undefined,
    });
    expect(console.error).toHaveBeenCalledWith("Command failed", error);
  });

  test("retains diagnostic detail when the translated message equals the diagnostic message", () => {
    const message = "Command failed"
    const error = new Error("Diagnostic detail")

    reportTiptapError({ id: "default-locale", message, displayMessage: message, error })

    expect(listener).toHaveBeenCalledWith({
      message,
      id: "tiptap:default-locale",
      description: error.message,
    })
  })

  test.each(["文件过大", null])("honors an explicit display description: %s", (displayDescription) => {
    const error = new Error("Diagnostic detail")

    reportTiptapError({
      id: "display-description",
      message: "Command failed",
      displayMessage: "本地化错误",
      displayDescription,
      error,
    })

    expect(listener).toHaveBeenCalledWith({
      message: "本地化错误",
      id: "tiptap:display-description",
      description: displayDescription ?? undefined,
    })
    expect(console.error).toHaveBeenCalledWith("Command failed", error)
  })

  test("shows the error detail and reuses the notification ID for repeated errors", () => {
    const error = new Error("The clipboard is unavailable")
    reportTiptapError({ id: "copy-markdown", message: "Could not copy Markdown", error })
    reportTiptapError({ id: "copy-markdown", message: "Rewritten copy", error })

    expect(listener).toHaveBeenNthCalledWith(1, {
      message: "Could not copy Markdown",
      id: "tiptap:copy-markdown",
      description: error.message,
    })
    expect(listener).toHaveBeenNthCalledWith(2, {
      message: "Rewritten copy",
      id: "tiptap:copy-markdown",
      description: error.message,
    })
    expect(console.error).toHaveBeenCalledWith("Could not copy Markdown", error)
  })

  test("omits the description when no error is given", () => {
    reportTiptapError({ id: "copy-markdown", message: "Could not copy Markdown" })

    expect(listener).toHaveBeenCalledWith({
      message: "Could not copy Markdown",
      id: "tiptap:copy-markdown",
      description: undefined,
    })
  })

  test.each([new Error("Command failed"), "Command failed", null])(
    "shows one notification when a toolbar command throws %s",
    (error) => {
      const editor = {
        isEditable: true,
        commands: { insertTable: () => {
          throw error
        } },
      } as unknown as Editor

      expect(insertTable(editor)).toBe(false)
      expect(listener).toHaveBeenCalledTimes(1)
      expect(listener).toHaveBeenCalledWith(expect.objectContaining({ message: "Could not insert the table", id: "tiptap:insert-table" }))
    }
  )

  test("shows a notification when a toolbar command rejects the change", () => {
    const editor = {
      isEditable: true,
      commands: { insertTable: () => false },
    } as unknown as Editor

    expect(insertTable(editor)).toBe(false)
    expect(listener).toHaveBeenCalledTimes(1)
  })

  test("unsubscribes the editor without leaving a notification listener", () => {
    unsubscribe()
    reportTiptapError({ id: "unmounted", message: "No editor remains" })
    expect(listener).not.toHaveBeenCalled()
    expect(console.error).toHaveBeenCalledWith("No editor remains", undefined)
  })

  test("keeps successful commands and unavailable controls quiet", () => {
    expect(runTiptapCommand({ id: "edit", message: "Could not edit", command: () => true })).toBe(true)
    expect(insertTable(null)).toBe(false)
    expect(insertTable({ isEditable: false } as Editor)).toBe(false)
    expect(listener).not.toHaveBeenCalled()
  })
})
