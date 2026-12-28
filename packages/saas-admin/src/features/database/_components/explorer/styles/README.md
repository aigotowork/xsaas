# 探索器局部样式

为运行栏、参数、范围、关系画布、详情和记录区提供探索器局部样式。

[DatabaseExplorer](<../database-explorer.tsx>) 导入样式；断点和尺寸引用 [探索器 tokens](<../../../_layouts/database-explorer.tokens.scss>)，页面面板布局样式由 `_layouts` 拥有。

| 路径 | 职责 |
| --- | --- |
| [explorer.scss](<explorer.scss>) | Block 间距、画布节点、响应式布局与滚动/选中状态 |

修改画布 DOM 读 [关系画布](<../relationship-canvas.tsx>)；调整整体面板空间见 [数据库布局](<../../../_layouts/README.md>)。
