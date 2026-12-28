# 编辑器画布

由 shell 挂载，组合生产 TipTap 节点、控件、扩展与图标，提供可编辑、静态节点、图标和契约视图。媒体使用本地 fixture callback。

| 路径 | 职责 |
| --- | --- |
| [index.ts](index.ts) | 画布及 coverage 导出 |
| [editor-module.tsx](editor-module.tsx) | TipTap 实例、Intl/EditorMessages/AntD 宿主、视图切换与私有静态预览 |
| [toolbar.tsx](toolbar.tsx) | 真实格式、结构、历史、表格和媒体控件组合 |
| [fixtures.ts](fixtures.ts)、[media-fixture.tsx](media-fixture.tsx) | 本地文档场景、图片与节点视图 |
| [coverage.ts](coverage.ts)、[reference.tsx](reference.tsx) | 单一源码/支持契约目录及其图标、用途和契约视图 |
| [editor.scss](editor.scss)、[editor.tokens.scss](editor.tokens.scss) | 预览样式及局部变量 |
| [verification/](verification/README.md) | 静态 fixture 生成、离线宿主和专项浏览器/可访问性验证 |

生产扩展和控件由[设计系统编辑器](../../../../../packages/ui/src/editor/README.md)拥有；本地媒体预览不代表 CMS 上传验收。聚合构建见[工作台工具](../../../tools/README.md)。

消息作用域为 `Intl(selected zh Admin.Editor) → EditorMessagesProvider → ConfigProvider/App → EditorContext`。本模块在 Intl 内使用 `useMessages(clientAdminEditorMessages)` 绑定真实标签、动态操作名与 ICU 参数，Markdown 粘贴失败也使用同一生成描述符；共享 UI 不读取产品目录。将边界留在 EditorModule 内，使完整工作台和独立编辑器预览共用相同组合。AntD 弹层仍挂在当前画布，主题 token 和本地编辑器实例的所有权保持不变。

`EditorWorkspace` 保有真实编辑器、场景、只读、错误订阅及 HTML/JSON 快照；同文件私有 `EditorStaticPreview` 只拥有完整 fixture/当前 HTML 的选择。两者始终挂在同一 EditorContext 下，通过原有 hidden 面板切换，因此切到图标或契约后仍保留静态选择和编辑内容。剪贴板继续派发真实 ClipboardEvent，静态 fixture 及节点来源标签沿用原入口。

`coverage.ts` 的 `editorSupportContracts` 同时供应非视觉能力列表和契约视图，记录真实消息 provider、基础扩展、共用 lowlight、静态高亮以及编辑工具的消费关系。静态高亮来自原有服务端 fixture 生成链，浏览器继续展示预生成 HTML；工作台不导入 server-only 静态扩展。
