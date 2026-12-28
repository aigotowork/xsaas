# 富文本节点

维护编辑与阅读共享的节点结构、渲染及局部排版。

[基础扩展集合](../tiptap-base-extensions.ts) 注册共享 schema，CMS 编辑器增加 React 视图；[正文样式入口](../../styles/content/README.md) 汇入节点 SCSS，CMS 静态 renderer 使用服务端代码块扩展。

| 路径 | 职责 |
| --- | --- |
| [alert-block/](alert-block/README.md) | 提示块 schema、DOM 输出与 React 节点视图 |
| [blockquote-node/](blockquote-node/README.md) | 引用块排版 |
| [code-block-node/](code-block-node/README.md) | 代码块排版与服务端静态高亮 |
| [heading-node/](heading-node/README.md) | 标题排版 |
| [horizontal-rule-node/](horizontal-rule-node/README.md) | 分隔线 schema 输出与样式 |
| [image-node/](image-node/README.md) | 正文与编辑态图片样式 |
| [list-node/](list-node/README.md) | 列表样式与任务项序列化 |
| [paragraph-node/](paragraph-node/README.md) | 段落排版、选区与基础编辑样式 |
| [table-node/](table-node/README.md) | 表格、选区与调整手柄样式 |

按要修改的节点进入子目录；宿主与 provider 边界见 [编辑器入口](../README.md)。
