/** @aiPurpose Exercise real editor readiness, command state and capability revocation across native view lifecycles. */
import { useEffect, useMemo, useRef, useState } from "react";
import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { Editor, EditorContext } from "@tiptap/react";
import { StarterKit } from "@tiptap/starter-kit";
import { expect, fn, userEvent, waitFor, within } from "storybook/test";
import { Button } from "@xsaas/ui/components/actions/button.tsx";
import { useTiptapEditor } from "./use-tiptap-editor";

const transaction = fn();

const meta = {
  title: "Design system/Editor/Lifecycle",
  component: EditorLifecycle,
  beforeEach() {
    transaction.mockClear();
  },
  parameters: { docs: { description: { component: "Actual TipTap mount/unmount/destroy with context and explicit-editor command consumers. Initial readiness and editor replacement require no synthetic transaction; no CMS request, clipboard or provider is involved." } } },
} satisfies Meta<typeof EditorLifecycle>;

export default meta;
type Story = StoryObj<typeof meta>;

/** @aiPurpose Verify initial mount and replacement enable commands without mutation, while unmount/destroy revoke access. @aiUsage Both consumers use the real shared hook and native can/chain behavior. */
export const MountReplaceAndDestroy: Story = {
  async play({ canvasElement }) {
    const canvas = within(canvasElement);
    const contextCommand = canvas.getByRole("button", { name: "Context bold" });
    const explicitCommand = canvas.getByRole("button", { name: "Explicit bold" });
    await expect(contextCommand).toBeDisabled();
    await expect(explicitCommand).toBeDisabled();
    await expect(canvas.queryByRole("textbox")).not.toBeInTheDocument();

    await userEvent.click(canvas.getByRole("button", { name: "Mount editor" }));
    await waitFor(async () => {
      await expect(contextCommand).toBeEnabled();
      await expect(explicitCommand).toBeEnabled();
    });
    await expect(canvas.getByRole("textbox", { name: "Lifecycle document" })).toHaveTextContent("Original document");
    await expect(transaction).not.toHaveBeenCalled();
    await userEvent.click(contextCommand);
    await waitFor(async () => {
      await expect(contextCommand).toHaveAttribute("aria-pressed", "true");
      await expect(explicitCommand).toHaveAttribute("aria-pressed", "true");
    });
    await expect(transaction).toHaveBeenCalled();

    await userEvent.click(canvas.getByRole("button", { name: "Unmount editor" }));
    await waitFor(async () => {
      await expect(contextCommand).toBeDisabled();
      await expect(explicitCommand).toBeDisabled();
    });
    await expect(canvas.getByRole("status", { name: "Context editor text" })).toHaveTextContent("Unavailable");
    await expect(canvas.getByRole("status", { name: "Explicit editor text" })).toHaveTextContent("Unavailable");

    transaction.mockClear();
    await userEvent.click(canvas.getByRole("button", { name: "Mount editor" }));
    await waitFor(() => expect(contextCommand).toBeEnabled());
    await expect(transaction).not.toHaveBeenCalled();
    await userEvent.click(canvas.getByRole("button", { name: "Replace editor" }));
    await waitFor(async () => {
      await expect(canvas.getByRole("status", { name: "Context editor text" })).toHaveTextContent("Replacement document");
      await expect(canvas.getByRole("status", { name: "Explicit editor text" })).toHaveTextContent("Replacement document");
      await expect(contextCommand).toBeEnabled();
      await expect(explicitCommand).toBeEnabled();
    });
    await expect(transaction).not.toHaveBeenCalled();

    await userEvent.click(canvas.getByRole("button", { name: "Destroy editor" }));
    await waitFor(async () => {
      await expect(contextCommand).toBeDisabled();
      await expect(explicitCommand).toBeDisabled();
    });
    await expect(canvas.getByRole("status", { name: "Context editor text" })).toHaveTextContent("Unavailable");
    await expect(canvas.getByRole("status", { name: "Explicit editor text" })).toHaveTextContent("Unavailable");
    await expect(canvas.queryByRole("textbox")).not.toBeInTheDocument();
  },
};

function EditorLifecycle() {
  const [editor, setEditor] = useState(() => createEditor({ content: "Original document" }));
  const host = useRef<HTMLDivElement>(null);
  const context = useMemo(() => ({ editor }), [editor]);
  useEffect(() => () => editor.destroy(), [editor]);

  return (
    <EditorContext.Provider value={context}>
      <section aria-label="Editor lifecycle" className="flex flex-col gap-4 p-4">
        <div className="flex flex-wrap gap-2">
          <Button onClick={() => {
            if (!host.current) {
              throw new Error("The lifecycle editor host did not mount");
            }
            editor.mount(host.current);
          }}>Mount editor</Button>
          <Button onClick={() => editor.unmount()}>Unmount editor</Button>
          <Button onClick={() => {
            if (!host.current) {
              throw new Error("The lifecycle editor host did not mount");
            }
            editor.destroy();
            setEditor(createEditor({ content: "Replacement document", element: host.current }));
          }}>Replace editor</Button>
          <Button onClick={() => editor.destroy()}>Destroy editor</Button>
        </div>
        <EditorCommands label="Context" />
        <EditorCommands label="Explicit" providedEditor={editor} />
        <div ref={host} />
      </section>
    </EditorContext.Provider>
  );
}

function EditorCommands({ label, providedEditor }: { label: string; providedEditor?: Editor }) {
  const { editor, editorState, canCommand } = useTiptapEditor(providedEditor);
  const available = !!editor && !!canCommand?.call(editor).toggleBold();
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button disabled={!available} aria-pressed={editor?.isActive("bold") ?? false} onClick={() => {
        editor?.chain().toggleBold().run();
      }}>{label} bold</Button>
      <output aria-label={`${label} editor text`}>{editorState?.doc.textContent ?? "Unavailable"}</output>
    </div>
  );
}

function createEditor({ content, element = null }: { content: string; element?: HTMLElement | null }) {
  return new Editor({
    element,
    extensions: [StarterKit],
    content: { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: content }] }] },
    editorProps: { attributes: { role: "textbox", "aria-label": "Lifecycle document", "aria-multiline": "true" } },
    onTransaction: transaction,
  });
}
