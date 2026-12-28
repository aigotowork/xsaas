# 标题节点样式

为富文本标题提供层级字号、字重与段落间距。

由 CMS 编辑器与 [正文样式入口](../../../styles/content/README.md) 显式加载，共享 TipTap 内容 tokens。

| 路径 | 职责 |
| --- | --- |
| [heading-node.scss](heading-node.scss) | `.tiptap.ProseMirror` 内 h1–h4 的标题排版 |

对应 schema 由宿主扩展提供；样式导入与导出导航见 [AGENTS.md](AGENTS.md) 和 [节点入口](../README.md)。
