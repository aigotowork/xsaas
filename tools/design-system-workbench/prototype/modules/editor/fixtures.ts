import type { JSONContent } from "@tiptap/core";
import { ALERT_BLOCK_NODE_NAME, ALERT_BLOCK_VARIANTS } from "@xsaas/ui/editor/nodes/alert-block/alert-block-types.ts";

const fixtureSvg = '<svg xmlns="http://www.w3.org/2000/svg" width="640" height="240" viewBox="0 0 640 240"><rect width="640" height="240" fill="#e0f2fe"/><circle cx="180" cy="120" r="72" fill="#0369a1"/><path d="M300 72h220v24H300zm0 48h160v24H300zm0 48h190v12H300z" fill="#0c4a6e"/></svg>';
export const localImage = `data:image/svg+xml,${encodeURIComponent(fixtureSvg)}`;
export const markdownFixture = "## Markdown 粘贴\n\n**加粗**、*斜体* 和 `inline code`。\n\n- 第一项\n- 第二项\n\n> 共享编辑基础设施。";

const tableFixture: JSONContent = {
  type: "table",
  content: [
    { type: "tableRow", content: [cell({ text: "模块", header: true }), cell({ text: "交付", header: true })] },
    { type: "tableRow", content: [cell({ text: "编辑器" }), cell({ text: "本地文档" })] },
    { type: "tableRow", content: [cell({ text: "渲染器" }), cell({ text: "静态 HTML" })] },
  ],
};

export const editorFixture: JSONContent = {
  type: "doc",
  content: [
    ...[1, 2, 3, 4, 5, 6].map((level) => ({ type: "heading", attrs: { level }, content: [{ type: "text", text: `H${level} · 内容层级` }] })),
    { type: "paragraph", content: [
      { type: "text", text: "选中文字，试用格式与结构。" },
      ...["bold", "italic", "strike", "code", "underline", "superscript", "subscript"].flatMap((type) => [
        { type: "text", text: type, marks: [{ type }] }, { type: "text", text: " · " },
      ]),
      { type: "text", text: "高亮", marks: [{ type: "highlight", attrs: { color: "var(--tt-color-highlight-yellow)" } }] },
      { type: "text", text: " 安全链接", marks: [{ type: "link", attrs: { href: "#editor-static" } }] },
    ] },
    { type: "paragraph", attrs: { textAlign: "center", backgroundColor: "var(--background)" }, content: [{ type: "text", text: "居中与节点背景" }] },
    { type: "blockquote", content: [{ type: "paragraph", content: [{ type: "text", text: "同一份结构，编辑态与阅读态各有适配。" }] }] },
    { type: "bulletList", content: [{ type: "listItem", content: [{ type: "paragraph", content: [{ type: "text", text: "无序列表" }] }] }] },
    { type: "orderedList", content: [{ type: "listItem", content: [{ type: "paragraph", content: [{ type: "text", text: "有序列表" }] }] }] },
    { type: "taskList", content: [false, true].map((checked) => ({ type: "taskItem", attrs: { checked }, content: [{ type: "paragraph", content: [{ type: "text", text: checked ? "已完成任务" : "待完成任务" }] }] })) },
    { type: "codeBlock", attrs: { language: "ts" }, content: [{ type: "text", text: 'const mode = "local";\nexport function preview() { return mode; }' }] },
    { type: "horizontalRule" },
    tableFixture,
    ...ALERT_BLOCK_VARIANTS.map((variant) => ({ type: ALERT_BLOCK_NODE_NAME, attrs: { variant, title: `${variant} 提示`, body: "标题、正文与样式都保留在本地文档中。" } })),
    { type: "image", attrs: { src: localImage, alt: "内置几何图片，本地 fixture，无上传", title: "本地 fixture" } },
    { type: "paragraph", content: [{ type: "text", text: "在此继续输入。" }] },
  ],
};

export const editorScenes: { id: string; label: string; content: JSONContent }[] = [
  { id: "document", label: "完整文档", content: editorFixture },
  { id: "table", label: "表格操作", content: { type: "doc", content: [tableFixture, { type: "paragraph" }] } },
  { id: "alert", label: "提示块编辑", content: { type: "doc", content: [{ type: ALERT_BLOCK_NODE_NAME, attrs: { variant: "info", title: "本地提示", body: "编辑标题、正文，再切换样式。" } }, { type: "paragraph" }] } },
  { id: "code", label: "代码语言", content: { type: "doc", content: [{ type: "codeBlock", attrs: { language: "ts" }, content: [{ type: "text", text: 'const mode = "local";' }] }, { type: "paragraph" }] } },
  { id: "text", label: "格式与 Markdown", content: { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "选中这段文字，应用格式或粘贴 Markdown。" }] }] } },
];

function cell({ text, header = false }: { text: string; header?: boolean }): JSONContent {
  return { type: header ? "tableHeader" : "tableCell", content: [{ type: "paragraph", content: [{ type: "text", text }] }] };
}
