# 编辑命令控件

把当前选区与命令能力转为按钮、菜单和操作回调。

[CMS 编辑器](../../../../saas-admin/src/features/cms/_components/editor/README.md) 与工作台 toolbar 组合控件；控件借助 [编辑工具](../utilities/README.md) 获取 editor、处理选区和报告失败，使用语义素材而非直接导入物理 SVG。

| 路径 | 职责 |
| --- | --- |
| [formatting/](formatting/README.md) | 行内标记、高亮、链接与对齐 |
| [history/](history/README.md) | 撤销与重做 |
| [media/](media/README.md) | 插入图片上传占位节点 |
| [structure/](structure/README.md) | 标题、列表、引用、提示块与代码块 |
| [table/](table/README.md) | 插入和修改表格 |

各命令的扩展前提、provider 与可见性规则见 [AGENTS.md](AGENTS.md) 及 [编辑器入口](../README.md)；扩展由宿主注册。
