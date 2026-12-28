# 媒体 alt 编辑

在媒体详情中编辑或清空当前媒体的 alt 文本。

详情页面传入媒体 ID 和当前值；EditAltText 使用共享 schema 调用 updateCmsMediaAction，成功后报告写后效果并刷新详情。

| 路径 | 职责 |
| --- | --- |
| [edit-alt-text.tsx](<edit-alt-text.tsx>) | 管理编辑表单、输入校验、取消和保留失败反馈。 |

服务端输入边界见 [媒体 schema](<../../../../../../../saas-server/src/modules/cms/schemas/media.schema.ts>)；页面组装见 [媒体详情](<../README.md>)。

[edit-alt-text.stories.tsx](<edit-alt-text.stories.tsx>) 验证失败时保留描述以及空字符串清除；页面刷新由 Storybook 框架替身观察，真实媒体服务仍需集成验证。
