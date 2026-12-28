# 编辑器物理 SVG

维护 TipTap 图形源，按编辑含义分组。

[编辑器素材族](../../assets/families/editor/README.md) 将这些 SVG 绑定为语义组件，编辑控件消费该素材族；图形本身不执行命令。

| 路径 | 职责 |
| --- | --- |
| [alignment/](alignment/README.md) | 文本对齐图形 |
| [commands/](commands/README.md) | 撤销、确认、复制等操作图形 |
| [content/](content/README.md) | 内容插入与提示块图形 |
| [formatting/](formatting/README.md) | 行内标记和高亮图形 |
| [headings/](headings/README.md) | 标题与级别图形 |
| [navigation/](navigation/README.md) | 菜单展开图形 |
| [structure/](structure/README.md) | 列表与表格结构图形 |

新增或替换图形时读 [AGENTS.md](AGENTS.md) 与 [素材契约](../../assets/README.md)；装饰图形的可访问名称由外层控件提供。
