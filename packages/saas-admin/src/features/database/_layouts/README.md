# 数据库工作台布局

分配数据库页面上下文、探索画布与辅助面板的空间和响应式披露。

[DatabaseInspector](<../_components/database-inspector.tsx>) 使用 DatabaseLayout；[探索器](<../_components/explorer/database-explorer.tsx>) 按 workspace-contract 提供命名 Block 和面板信号。查询与执行状态留在调用方。

| 路径 | 职责 |
| --- | --- |
| [database-layout.tsx](<database-layout.tsx>) | AdminPage 组合及数据库上下文 Drawer |
| [database-explorer-layout.tsx](<database-explorer-layout.tsx>) | 画布、范围、详情、结果面板的尺寸与焦点 |
| [database-explorer-layout.scss](<database-explorer-layout.scss>) | 探索器全局区域、停靠和 Drawer 样式 |
| [database-explorer.tokens.scss](<database-explorer.tokens.scss>) | 布局与局部 Block 共用的尺寸、颜色与断点 |

面板合同见 [workspace-contract](<../_components/explorer/workspace-contract.ts>)；检查场景模型见 [数据库检查](<../../../../../../docs/data/inspection.md>)。
