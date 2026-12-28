# 列表与任务项

统一列表排版和任务项静态 HTML 的可访问标记。

基础扩展集合注册 TaskItem；CMS 编辑器与正文入口加载 SCSS，复用编辑器素材族中的 task-list.css 遮罩。

| 路径 | 职责 |
| --- | --- |
| [list-node.scss](list-node.scss) | 嵌套列表、任务项复选框与勾选遮罩样式 |
| [task-item-extension.ts](task-item-extension.ts) | 任务项 DOM 序列化，为 checkbox 保留可访问名称 |
| [task-item-extension.test.ts](task-item-extension.test.ts) | 任务文字、回调和空项名称的序列化验证 |

命令转换见 [列表辅助](../../controls/structure/list-button/README.md)；schema 接入与导出见 [AGENTS.md](AGENTS.md)。
