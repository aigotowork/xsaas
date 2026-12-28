# CMS 富文本组合

为集合内容表单组合 TipTap 编辑器、CMS 图片上传与管理员复制反馈。

`CmsEntryForm` 延迟加载 SimpleEditor；通用控件和扩展来自 [设计系统编辑器](<../../../../../../ui/src/editor/README.md>)，CMS Actions 与 admin provider 留在本业务边界。

| 路径 | 职责 |
| --- | --- |
| [image-upload.ts](<image-upload.ts>) | 以集合上下文调用上传 Action，检查大小与取消状态并回报进度。 |
| [copy-markdown-button/](<copy-markdown-button/README.md>) | 当前文档的 Markdown 复制适配。 |
| [image-upload-node/](<image-upload-node/README.md>) | 图片上传占位节点、媒体选择与安全插入。 |
| [simple/](<simple/README.md>) | 内容同步、格式工具栏与富文本编辑器。 |
| [AGENTS.md](<AGENTS.md>)、[.xmeta.yaml](<.xmeta.yaml>) | 组件使用约束和说明元数据。 |

业务表单入口见 [CmsEntryForm](<../../[collection]/_components/cms-entry-form.tsx>)；使用约束先读本目录 AGENTS。

编辑器几何由 [cms-editor.tokens.scss](<cms-editor.tokens.scss>) 在本地拥有，间距和边框复用共享设计系统。实际富文本、复制、上传失败和媒体重试场景见 [simple/cms-editor.stories.tsx](<simple/cms-editor.stories.tsx>)；剪贴板和上传仅在预览边界受控。
