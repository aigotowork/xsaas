# CMS 编辑区域布局

为条目编辑和版本历史安排响应式内容区域。

由 CmsEntryForm 与 VersionHistory 传入业务内容；布局只组合 slot 与滚动区域，编辑状态和操作仍由调用组件持有。

| 路径 | 职责 |
| --- | --- |
| [cms-editor-layout.tsx](<cms-editor-layout.tsx>) | 安排语言上下文、正文和发布区域。 |
| [cms-version-history-layout.tsx](<cms-version-history-layout.tsx>) | 安排版本选择与比较区，保持抽屉内的滚动边界。 |

内容与操作拥有者见 [集合组件](<../README.md>)。

[cms-authoring.tokens.scss](<cms-authoring.tokens.scss>) 拥有发布侧栏与版本选择栏的响应式几何；与真实表单相同的 slot 组合见 [媒体和版本场景](<../cms-media-version.stories.tsx>)。

响应式条件通过 Sass `@use` 引入设计系统的 `$medium-min` / `$wide-min`；保持 48rem / 80rem 查询和现有列宽，页面不复制断点。
