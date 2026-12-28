# 数据展示组件

为调用方传入的数据提供头像、状态、卡片与原生表格结构。

Dashboard 计费历史和通用 EmptyStateCard 组合这些展示插槽；Avatar 复用 Base UI。

| 路径 | 职责 |
| --- | --- |
| [avatar.tsx](avatar.tsx) | 头像图片与加载失败回退 |
| [badge.tsx](badge.tsx) | 短状态的语义样式变体 |
| [card.tsx](card.tsx) | 卡片头、标题、描述、正文和底部插槽 |
| [table.tsx](table.tsx) | 表格分区、行、表头、单元格和标题 |

[table.stories.tsx](table.stories.tsx) 使用真实 Card、Avatar fallback、Badge 与语义表格，展示长身份名称和保留表头的空结果；数据为本地 fixture，无网络读取。

`Table` 的 `containerOverflow` 默认是 `"auto"`，由原有外层容器管理溢出。调用方已有具名、可键盘访问的滚动区域时，传 `containerOverflow="visible"`，让该祖先独占滚动，避免嵌套滚动容器。此选项仅作用于容器；`className`、原生属性和 ref 仍属于 `<table>`，调用方继续负责滚动区域的名称、焦点和键盘访问。

完整导出与接入条件见 [AGENTS.md](AGENTS.md)，精确 props 看对应源码；分类导航见 [基础组件](../README.md)。
