# 提示块节点

维护 alertBlock 的属性、Markdown/HTML 表示、编辑态视图与工具条选择状态。

共享扩展集合使用非 React schema，CMS 编辑器使用 ReactNodeView；提示块控件消费属性与选择状态，DOM 输出复用 Alert 样式与语义图形。

| 路径 | 职责 |
| --- | --- |
| [alert-block-types.ts](alert-block-types.ts) | 稳定节点标识、属性默认值与变体归一化 |
| [alert-block-extension.ts](alert-block-extension.ts) | TipTap schema、HTML/Markdown 序列化与插入命令 |
| [alert-block.ts](alert-block.ts) | 与共享 Alert 表现一致的 DOMOutputSpec |
| [alert-block-editor-extension.tsx](alert-block-editor-extension.tsx) | 为共享 schema 注册 ReactNodeView |
| [alert-block-node.tsx](alert-block-node.tsx) | 编辑标题/正文和当前节点选择反馈 |
| [alert-block-toolbar-state.ts](alert-block-toolbar-state.ts) | 选中提示块变体与更新回调的临时订阅 |
| [alert-block.test.ts](alert-block.test.ts) | 提示块属性、DOM 与序列化行为验证 |

精确导出看 [AGENTS.md](AGENTS.md)；工具条接入看 [提示块控件](../../controls/structure/alert-block-button/README.md)。
