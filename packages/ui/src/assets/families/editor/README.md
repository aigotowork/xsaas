# 编辑器语义素材

为编辑命令绑定已有 SVG，同时提供不依赖 React 的提示块图标和任务清单遮罩。

[编辑控件](../../../editor/controls/README.md) 使用语义组件；物理图形由 [editor/icons](../../../editor/icons/README.md) 维护。提示块 DOM 输出和列表样式分别消费专用资源。

| 路径 | 职责 |
| --- | --- |
| [alignment.ts](alignment.ts) | 左、中、右与两端对齐 |
| [commands.ts](commands.ts) | 撤销、重做、确认、复制、删除与链接操作 |
| [content.ts](content.ts) | 插入图片、引用、分隔线、代码、链接与提示块 |
| [formatting.ts](formatting.ts) | 行内 marks 与高亮 |
| [headings.ts](headings.ts) | 标题与标题级别 |
| [navigation.ts](navigation.ts) | 编辑菜单展开箭头 |
| [structure.ts](structure.ts) | 列表与表格结构 |
| [callout.ts](callout.ts) | 为提示块构造 Lucide DOM 节点 |
| [lucide-icons.d.ts](lucide-icons.d.ts) | 为四个公开图标子路径补上基于上游 builder 的数据类型 |
| [task-list.css](task-list.css) | 编辑与静态正文共用的勾选遮罩变量 |

资源选择和主题规则见 [素材契约](../../README.md)；此处提供图形，命令行为归编辑控件。
