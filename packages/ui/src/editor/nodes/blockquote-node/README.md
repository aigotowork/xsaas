# 引用块样式

为富文本中的 blockquote 提供引用标线与段落间距。

由 CMS 编辑器与 [正文样式入口](../../../styles/content/README.md) 显式加载，共享 TipTap 内容 tokens。

| 路径 | 职责 |
| --- | --- |
| [blockquote-node.scss](blockquote-node.scss) | `.tiptap.ProseMirror` 中的引用块、标线和段落间距 |

对应 schema 由宿主扩展提供；样式导入与导出导航见 [AGENTS.md](AGENTS.md) 和 [节点入口](../README.md)。
