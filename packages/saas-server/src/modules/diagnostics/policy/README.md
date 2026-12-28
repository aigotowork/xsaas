# 数据库观测预算

[database-explorer.ts](database-explorer.ts) 声明 statement、plan node 和结果图节点/边的有界预算。[查询执行观测](../../../runtime/storage/execution.ts)、后台 Inspector 与 [Admin explorer](../../../../../saas-admin/src/features/database/README.md) 使用同一份界限。

这里只声明预算，不截断业务数据或执行查询。实际截断、partial 覆盖和计划诊断从 [诊断入口](../README.md) 进入，调大预算前核对 [检查设计](../../../../../../docs/data/inspection.md) 中的观测成本。
