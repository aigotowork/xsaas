# CMS Markdown 复制按钮

将当前 TipTap 文档转换成 Markdown 并接入管理员复制反馈。

由 SimpleEditor 工具栏消费，读取当前编辑器上下文，使用 `useAdminCopy` 提供复制与提示。

| 路径 | 职责 |
| --- | --- |
| [index.ts](<index.ts>) | 导出 CMS 复制按钮。 |
| [copy-markdown-button.tsx](<copy-markdown-button.tsx>) | 从编辑器文档生成 Markdown，并渲染复制控件。 |
| [copy-markdown-button.test.tsx](<copy-markdown-button.test.tsx>) | 真实复制回调与原生序列化器回归，保留标题、标记、链接与列表且不重复展开扩展。 |
| [AGENTS.md](<AGENTS.md>)、[.xmeta.yaml](<.xmeta.yaml>) | 使用边界和组件说明元数据。 |

工具栏组装见 [SimpleEditor](<../simple/README.md>)；上下文要求见本目录 AGENTS。

静态 Markdown 渲染器自行展开扩展，复制调用传入当前编辑器的 `extensionManager.baseExtensions`（含核心扩展和配置后的根扩展）。不传入已经扁平化的 `extensions`，避免再次展开 StarterKit 等组合扩展并产生重复定义。单测使用无 DOM 视图的真实 CMS 编辑器检查序列化；首次挂载可用性与销毁保护仍由共享编辑器生命周期场景验收。
