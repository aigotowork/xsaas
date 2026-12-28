# 数据库关系探索器

在同一工作区关联预设查询、数据关系图、执行计划、记录和所选对象详情。

[DatabaseInspector](<../database-inspector.tsx>) 懒加载入口；执行使用 browserHttpClient 的类型化场景方法。explorer-state 保留按场景区分的提交快照与请求身份，布局在父级 `_layouts`。

| 路径 | 职责 |
| --- | --- |
| [database-explorer.tsx](<database-explorer.tsx>) | URL 模式、查询运行、取消和各 Block 的组装 |
| [explorer-state.ts](<explorer-state.ts>) | 请求关联、执行快照、参数与结果图的纯状态规则 |
| [explorer-state.test.ts](<explorer-state.test.ts>) | 迟到响应、失败保留、参数规范化和图选择回归 |
| [workspace-contract.ts](<workspace-contract.ts>) | 布局槽、面板和显式披露信号合同 |
| [query-runner.tsx](<query-runner.tsx>) | 场景、参数及运行控制 |
| [graph-scope.tsx](<graph-scope.tsx>) | 图中实体范围选择 |
| [relationship-canvas.tsx](<relationship-canvas.tsx>) | 查询/数据/计划视图、图节点及定位 |
| [execution-details.tsx](<execution-details.tsx>) | 执行摘要、诊断及所选实体/记录/计划详情 |
| [result-records.tsx](<result-records.tsx>) | 结果表与选中记录衔接 |
| [explorer.stories.tsx](<explorer.stories.tsx>) | 真实工作区运行、停止等待、范围/字段选择、局部记录筛选、SQL/计划披露、旧快照和画布模式；复用上级受控 fixture |
| [styles/](<styles/README.md>) | 探索器各局部 Block 的样式 |

语义与数据协议见 [探索合同](<../../../../../../saas-server/src/modules/administration/database-inspector/explorer-contracts.ts>)；面板尺寸和显隐见 [数据库布局](<../../_layouts/README.md>)。

记录选择列和单选按钮使用本地化名称，并保留未筛选结果的行序号；折叠参数按钮名称包含可见数量。旧快照提示使用语义警告色与具名说明，窄屏隐藏文字后仍可访问。画布场景通过原生单选键盘交互切换模式，并等待节点固定状态稳定。
