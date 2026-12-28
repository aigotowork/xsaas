/** @aiPurpose Exercise production TipTap editing, Markdown copying and the real image node and media picker. */
import { useMemo, useState, type ComponentProps } from "react";
import { Controller, useForm } from "react-hook-form";
import { Button, Space } from "antd";
import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { EditorContent, EditorContext, ReactNodeViewRenderer, useEditor } from "@tiptap/react";
import { Markdown } from "@tiptap/markdown";
import { expect, fn, userEvent, waitFor, within } from "storybook/test";
import { getTiptapBaseExtensions } from "@xsaas/ui/editor/tiptap-base-extensions.ts";
import { CMS_IMAGES_API_ROUTE } from "@xsaas/app/config/constants.ts";
import { SimpleEditor } from "./simple-editor";
import { CopyMarkdownButton } from "../copy-markdown-button/copy-markdown-button";
import { ImageUploadNode } from "../image-upload-node/image-upload-node";
import { ImageUploadNode as ImageUploadExtension } from "../image-upload-node/image-upload-node-extension";
import { MediaLibraryPicker } from "../image-upload-node/media-library-picker";
import { CmsScenario, cmsScenarioMessages } from "../../scenarios/cms-scenario.preview.tsx";
import { scenarioContent, scenarioMedia } from "../../scenarios/cms.fixture.ts";
import { listCmsMediaForPickerAction } from "../../scenarios/cms-actions.mock.ts";

const selectMedia = fn<ComponentProps<typeof MediaLibraryPicker>["onSelect"]>();
const controlledEditorChange = fn<(content: unknown) => void>();
const acknowledgedText = "Acknowledged editorial content.";
const acknowledgedContent = { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: acknowledgedText }] }] };

const meta = {
  title: "CMS/Rich text editor", component: SimpleEditor,
  subcomponents: { CopyMarkdownButton, ImageUploadNode, MediaLibraryPicker },
  args: { content: scenarioContent, onChange: fn(), editable: true },
  decorators: [(Story, context) => <CmsScenario dark={context.globals.theme === "dark"}><div className="p-4"><Story /></div></CmsScenario>],
  parameters: { docs: { description: { component: "Actual TipTap editor and node views. Clipboard is replaced locally and restored; media reads are typed fixtures. Upload failures reject locally, with no network request. Browser/a11y gates remain enabled." } } },
} satisfies Meta<typeof SimpleEditor>;
export default meta;
type Story = StoryObj<typeof meta>;

export const EditContent: Story = {
  async play({ canvasElement, globals, args }) {
    let phase = "messages";
    const target: { content?: HTMLElement } = {};
    if ("__vitest_browser__" in globalThis) {
      const { onTestFailed } = await import("vitest");
      onTestFailed(() => {
        const content = target.content;
        const activeElement = canvasElement.ownerDocument.activeElement;
        console.info("[CMS editor failed phase]", JSON.stringify({
          phase,
          activeElement: activeElement ? {
            tag: activeElement.tagName,
            role: activeElement.getAttribute("role"),
            insideCanvas: canvasElement.contains(activeElement),
          } : null,
          textbox: content ? {
            tag: content.tagName,
            connected: content.isConnected,
            editable: content.isContentEditable,
            focused: content === activeElement,
          } : null,
        }));
      });
    }
    const { editor } = await cmsScenarioMessages(globals.locale);
    phase = "textbox";
    const content = await within(canvasElement).findByRole("textbox", { name: editor.contentArea() });
    target.content = content;
    phase = "native keyboard";
    // ProseMirror selection needs trusted browser input in the native browser runner.
    const keyboard = "__vitest_browser__" in globalThis
      ? (await import("vitest/browser")).userEvent
      : userEvent;
    phase = "type";
    await keyboard.type(content, " Revised.");
    phase = "text assertion";
    await expect(content).toHaveTextContent("Revised.");
    phase = "change assertion";
    await expect(args.onChange).toHaveBeenCalled();
    phase = "play complete";
  },
};
export const ReadOnly: Story = { args: { editable: false } };
export const DarkEditor: Story = { ...EditContent, globals: { theme: "dark" } };
/** @aiPurpose Pin real RHF dirty ownership across native editor acknowledgements and editability changes. @aiUsage Run with the production editor/providers; only trusted user edits emit form changes. */
export const ControlledForm: Story = {
  beforeEach() {
    controlledEditorChange.mockClear();
  },
  render: () => <ControlledFormScenario />,
  async play({ canvasElement, globals }) {
    const { editor } = await cmsScenarioMessages(globals.locale);
    const canvas = within(canvasElement);
    const content = await canvas.findByRole("textbox", { name: editor.contentArea() });
    const state = canvas.getByRole("status", { name: "Form state" });
    await expect(state).toHaveTextContent("clean");
    await expect(controlledEditorChange).not.toHaveBeenCalled();

    await userEvent.click(canvas.getByRole("button", { name: "Acknowledge content" }));
    await waitFor(() => expect(content.textContent).toBe(acknowledgedText));
    await expect(state).toHaveTextContent("clean");
    await expect(controlledEditorChange).not.toHaveBeenCalled();
    await userEvent.click(canvas.getByRole("button", { name: "Disable editing" }));
    await waitFor(() => expect(content).toHaveAttribute("contenteditable", "false"));
    await expect(state).toHaveTextContent("clean");
    await expect(controlledEditorChange).not.toHaveBeenCalled();
    await userEvent.click(canvas.getByRole("button", { name: "Enable editing" }));
    await waitFor(() => expect(content).toHaveAttribute("contenteditable", "true"));
    await expect(state).toHaveTextContent("clean");
    await expect(controlledEditorChange).not.toHaveBeenCalled();

    const keyboard = "__vitest_browser__" in globalThis
      ? (await import("vitest/browser")).userEvent
      : userEvent;
    await keyboard.type(content, " Revised.");
    await expect(content).toHaveTextContent("Revised.");
    await waitFor(() => expect(state).toHaveTextContent("dirty"));
    await expect(controlledEditorChange).toHaveBeenCalled();
    const userChanges = controlledEditorChange.mock.calls.length;
    await userEvent.click(canvas.getByRole("button", { name: "Acknowledge content" }));
    await waitFor(() => expect(content.textContent).toBe(acknowledgedText));
    await expect(state).toHaveTextContent("clean");
    await expect(controlledEditorChange).toHaveBeenCalledTimes(userChanges);
  },
};
export const CopyDocument: Story = {
  render: () => <CopyScenario />,
  beforeEach() {
    const previous = Object.getOwnPropertyDescriptor(navigator, "clipboard");
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: fn().mockResolvedValue(undefined) } });
    return () => {
      if (previous) {
        Object.defineProperty(navigator, "clipboard", previous);
      } else {
        Reflect.deleteProperty(navigator, "clipboard");
      }
    };
  },
  async play({ canvasElement, globals }) {
    const { editor } = await cmsScenarioMessages(globals.locale);
    const copy = within(canvasElement).getByRole("button", { name: editor.copyMarkdown() });
    await waitFor(() => expect(copy).toBeEnabled());
    await userEvent.click(copy);
    await expect(navigator.clipboard.writeText).toHaveBeenCalledWith(expect.stringContaining("editorial workflow"));
  },
};
export const ImageUploadPlaceholder: Story = {
  render: () => <UploadScenario />,
  async play({ canvasElement, globals }) {
    const { editor } = await cmsScenarioMessages(globals.locale);
    await within(canvasElement).findByRole("button", { name: editor.chooseLibrary() });
    const input = canvasElement.querySelector<HTMLInputElement>('input[type="file"]');
    if (!input) {
      throw new Error("The production upload input did not mount");
    }
    await userEvent.upload(input, new File(["image fixture"], "editorial.png", { type: "image/png" }));
    const canvas = within(canvasElement);
    await expect(await canvas.findByRole("alert")).toHaveTextContent(editor.errorUpload());
    await expect(canvas.getByRole("button", { name: editor.retryUpload() })).toBeEnabled();
    await expect(canvas.getByRole("progressbar", { name: "editorial.png" })).toHaveAttribute("aria-valuenow", "0");
  },
};
export const PickerWithMedia: Story = {
  beforeEach() {
    selectMedia.mockClear();
    listCmsMediaForPickerAction.mockResolvedValue({ data: { media: [scenarioMedia], page: 1, limit: 20 } });
  },
  render: () => <MediaLibraryPicker onSelect={selectMedia} onCancel={fn()} />,
  async play({ canvasElement }) {
    const button = await within(canvasElement).findByRole("button", { name: scenarioMedia.fileName });
    await userEvent.click(button);
    await expect(selectMedia).toHaveBeenCalledWith(`${CMS_IMAGES_API_ROUTE}/${scenarioMedia.bucketKey}`, scenarioMedia.alt, undefined, undefined);
  },
};
export const RetryMediaRead: Story = {
  render: () => <MediaLibraryPicker onSelect={fn()} onCancel={fn()} />,
  async play({ canvasElement, globals }) {
    const { editor } = await cmsScenarioMessages(globals.locale);
    const canvas = within(canvasElement);
    const retry = await canvas.findByRole("button", { name: editor.retryLoadMedia() });
    listCmsMediaForPickerAction.mockResolvedValue({ data: { media: [], page: 1, limit: 20 } });
    await userEvent.click(retry);
    await expect(await canvas.findByText(editor.noMedia())).toBeVisible();
    await expect(canvas.queryByRole("alert")).not.toBeInTheDocument();
  },
};

function ControlledFormScenario() {
  const form = useForm<{ content: unknown }>({ defaultValues: { content: scenarioContent } });
  const [editable, setEditable] = useState(true);
  function acknowledgeContent() {
    form.reset({ content: acknowledgedContent });
  }
  return <form method="post" aria-label="Controlled editorial form">
    <Space>
      <Button htmlType="button" onClick={acknowledgeContent}>Acknowledge content</Button>
      <Button htmlType="button" onClick={() => setEditable(!editable)}>{editable ? "Disable editing" : "Enable editing"}</Button>
      <output aria-label="Form state">{form.formState.isDirty ? "dirty" : "clean"}</output>
    </Space>
    <Controller control={form.control} name="content" render={({ field }) => <SimpleEditor content={field.value} editable={editable} onChange={(content) => {
      field.onChange(content);
      controlledEditorChange(content);
    }} />} />
  </form>;
}

function CopyScenario() {
  const editor = useEditor({ extensions: [...getTiptapBaseExtensions(), Markdown], content: scenarioContent, immediatelyRender: false, editorProps: { attributes: { "aria-label": "Editorial document" } } });
  const value = useMemo(() => ({ editor }), [editor]);
  return <EditorContext.Provider value={value}><CopyMarkdownButton /><EditorContent editor={editor} /></EditorContext.Provider>;
}
function UploadScenario() {
  const editor = useEditor({ immediatelyRender: false,
    extensions: [...getTiptapBaseExtensions(), ImageUploadExtension.extend({ addNodeView() { return ReactNodeViewRenderer(ImageUploadNode); } }).configure({ maxSize: 1024, upload: () => Promise.reject(new Error("Scenario upload refused")) })],
    content: { type: "doc", content: [{ type: "imageUpload" }] }, editorProps: { attributes: { "aria-label": "Image insertion document" } },
  });
  return <div className="simple-editor-wrapper"><EditorContent editor={editor} /></div>;
}
