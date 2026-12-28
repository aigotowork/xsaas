# 分析场景展示组件

展示分析配置状态、原生场景的解释与查询配方、事件契约和来源覆盖。

[AnalyticsScreen](<../analytics-screen.tsx>) 组合这些块；目录数据来自浏览器安全的 [analytics 入口](<../../../../../saas-server/src/modules/analytics/README.md>)，筛选与序列化复用父目录 presentation。这里提供配方展示与复制。

| 路径 | 职责 |
| --- | --- |
| [analytics-status.tsx](<analytics-status.tsx>) | 配置、投递诊断摘要和资源入口 |
| [scenario-analysis.tsx](<scenario-analysis.tsx>) | 场景人群、步骤、窗口及使用限制 |
| [scenario-queries.tsx](<scenario-queries.tsx>) | 场景查询的请求体与复制操作 |
| [scenario-copy.ts](<scenario-copy.ts>) | 按原生场景 ID 读取本地化说明 |
| [event-contracts.tsx](<event-contracts.tsx>) | 事件分类、字段和生产者接线说明 |
| [source-coverage.tsx](<source-coverage.tsx>) | 场景或查询所需生产者的覆盖状态 |
| [analytics.stories.tsx](<analytics.stories.tsx>) | 原生获取/部分接线/运维回退、事件披露、精确请求复制、配置/投递诊断及英/西/中文 Property 资源披露；剪贴板受控，不访问 GA |

页面 URL 状态和能力边界见 [分析页面入口](<../README.md>)；原生查询语义见 [分析后台设计](<../../../../../../docs/analytics/admin-and-ga.md>)。

请求体与筛选配方可用键盘聚焦、滚动；事件展开列用本地化表头说明来源覆盖。场景描述行使用原生响应式填充，兼容窄屏单列布局。

Property 资源场景分别将未配置、无效测量 ID 与有效数字 Property ID 传入原生纯 resolver。真实帮助 Popover 保留延迟挂载、所有不同作用域说明与缺失键；场景验证键盘聚焦、Escape 返回、重新打开及资源链接合同，不打开外部链接。
