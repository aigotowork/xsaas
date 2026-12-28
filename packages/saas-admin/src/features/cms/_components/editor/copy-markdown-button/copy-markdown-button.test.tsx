/** @aiPurpose Exercise the real copy callback and native Markdown serializer without mounting an editor view. */
import { isValidElement } from "react";
import { Editor } from "@tiptap/core";
import { Markdown } from "@tiptap/markdown";
import { afterEach, expect, test, vi } from "vitest";
import { DEFAULT_LOCALE } from "@xsaas/app/config/i18n/config.ts";
import { clientAdminEditorMessages, type ClientAdminEditorMessages } from "@xsaas/app/generated/i18n/messages.ts";
import { getMessages } from "@xsaas/i18n/translator.ts";
import { getTiptapBaseExtensions } from "@xsaas/ui/editor/tiptap-base-extensions.ts";
import { CopyMarkdownButton } from "./copy-markdown-button";

const runtime = vi.hoisted(() => ({
  editor: null as Editor | null,
  messages: null as ClientAdminEditorMessages | null,
  copy: vi.fn<({ value }: { value: string }) => Promise<void>>(),
  error: vi.fn(),
}));

vi.mock("antd", () => ({ Button: "button", App: { useApp: () => ({ message: { error: runtime.error } }) } }));
vi.mock("@xsaas/i18n/client.ts", () => ({ useMessages: () => runtime.messages }));
vi.mock("@xsaas/ui/editor/utilities/use-tiptap-editor.ts", () => ({ useTiptapEditor: () => ({ editor: runtime.editor }) }));
vi.mock("@xsaas/saas-admin/features/_components/console/use-admin-copy.ts", () => ({
  useAdminCopy: () => ({ copy: runtime.copy, hasCopied: false }),
}));

afterEach(() => {
  runtime.editor?.destroy();
  runtime.editor = null;
  vi.restoreAllMocks();
});

test("copies formatted CMS content without expanding bundled extensions twice", async () => {
  const warnings = vi.spyOn(console, "warn");
  runtime.messages = await getMessages({ locale: DEFAULT_LOCALE, module: clientAdminEditorMessages });
  runtime.copy.mockResolvedValue(undefined);
  runtime.editor = new Editor({
    element: null,
    extensions: [...getTiptapBaseExtensions(), Markdown],
    content: { type: "doc", content: [
      { type: "heading", attrs: { level: 2 }, content: [{ type: "text", text: "Review" }] },
      { type: "paragraph", content: [
        { type: "text", text: "Draft", marks: [{ type: "bold" }] },
        { type: "text", text: " " },
        { type: "text", text: "reference", marks: [{ type: "link", attrs: { href: "/docs" } }] },
      ] },
      { type: "bulletList", content: [
        { type: "listItem", content: [{ type: "paragraph", content: [{ type: "text", text: "Publish" }] }] },
      ] },
    ] },
  });

  const control = CopyMarkdownButton();
  if (!isValidElement<{ disabled: boolean; onClick: () => void }>(control)) {
    throw new Error("Expected the production copy control");
  }
  expect(control.props.disabled).toBe(false);
  control.props.onClick();

  await vi.waitFor(() => expect(runtime.copy).toHaveBeenCalledOnce());
  expect(runtime.copy).toHaveBeenCalledWith({ value: expect.stringContaining("## Review") });
  expect(runtime.copy).toHaveBeenCalledWith({ value: expect.stringContaining("**Draft** [reference](/docs)") });
  expect(runtime.copy).toHaveBeenCalledWith({ value: expect.stringContaining("- Publish") });
  expect(warnings).not.toHaveBeenCalled();
  expect(runtime.error).not.toHaveBeenCalled();
});
