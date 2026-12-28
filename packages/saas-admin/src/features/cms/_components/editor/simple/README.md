# CMS 富文本编辑器

接收集合表单的内容和回调，组合 TipTap 扩展、格式工具栏及本地化错误反馈。

由 CmsEntryForm 以浏览器动态组件加载；复用设计系统控件，并在本层配置 CMS 上传和 Markdown 复制。

| 路径 | 职责 |
| --- | --- |
| [simple-editor.tsx](<simple-editor.tsx>)、[simple-editor.scss](<simple-editor.scss>) | 编辑器、工具栏、内容回调与样式。 |
| [simple-editor.test.tsx](<simple-editor.test.tsx>) | 无需创建浏览器编辑视图的组件组合回归。 |
| [simple-editor-content-sync.ts](<simple-editor-content-sync.ts>)、[simple-editor-content-sync.test.ts](<simple-editor-content-sync.test.ts>) | 判定外部内容同步，避免相同输入重置当前编辑。 |
| [data/](<data/README.md>) | 保留的示例 TipTap 文档。 |
| [AGENTS.md](<AGENTS.md>)、[.xmeta.yaml](<.xmeta.yaml>) | 使用约束和组件说明元数据。 |

上传和复制职责见 [CMS 编辑器组合](<../README.md>)；调用方式见本目录 AGENTS。

[cms-editor.stories.tsx](<cms-editor.stories.tsx>) 使用真实 TipTap 文档和控件覆盖编辑、只读、暗色、Markdown 复制、上传失败、媒体选择和失败重试；`ControlledForm` 以真实 RHF Controller 覆盖保存确认后的 reset、editable 往返与后续用户编辑。内容选择与外部同步仍由原有同步模块负责；此场景不验证真实上传服务。

调用方拥有已确认内容和 dirty 基线。程序化同步使用 TipTap 原生 `setContent(..., {emitUpdate:false})` 和 `setEditable(..., false)`，不调用表单的用户修改回调；实际编辑事务继续通过 `onUpdate` 发送内容。受控场景同时检查无额外回调、clean → dirty → clean 及实际文档变化，不用虚拟编辑器替代这些边界。

原生浏览器场景用可信键盘输入编辑 ProseMirror，保留真实文档变化和 `onChange` 断言；上传失败场景同时检查具名进度条。媒体选择和重试继续运行生产读取 effect。Markdown 复制的初始可用性由共享 `useTiptapEditor` 就绪订阅负责，浏览器验收必须同时覆盖首次挂载与销毁保护。
