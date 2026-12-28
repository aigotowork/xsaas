import { Node } from "@tiptap/core";
import { NodeViewWrapper, ReactNodeViewRenderer, type NodeViewProps } from "@tiptap/react";
import { localImage } from "./fixtures";

// The canonical button inserts imageUpload. This local host replaces its CMS node view;
// it only inserts an embedded fixture and never pretends to upload a file.
export const LocalMediaFixture = Node.create({
  name: "imageUpload",
  group: "block",
  atom: true,
  parseHTML: () => [{ tag: 'div[data-local-media-fixture]' }],
  renderHTML: () => ["div", { "data-local-media-fixture": "" }, "本地媒体占位 · 无上传服务"],
  addNodeView: () => ReactNodeViewRenderer(LocalMediaPlaceholder),
});

function LocalMediaPlaceholder({ editor, getPos, node, deleteNode }: NodeViewProps) {
  function insertFixture() {
    const position = getPos();
    if (position === undefined || !editor.isEditable) {
      return;
    }
    editor.chain().focus().insertContentAt({ from: position, to: position + node.nodeSize }, {
      type: "image", attrs: { src: localImage, alt: "内置几何图片，本地 fixture，无上传" },
    }).run();
  }
  return <NodeViewWrapper className="ds-editor-media" contentEditable={false}>
    <strong>本地媒体占位</strong><span>宿主 callback 只插入内置图片；未连接文件上传或媒体库。</span>
    <div className="ds-editor-actions"><button type="button" disabled={!editor.isEditable} onClick={insertFixture}>插入内置图片</button><button type="button" disabled={!editor.isEditable} onClick={deleteNode}>移除占位</button></div>
  </NodeViewWrapper>;
}
