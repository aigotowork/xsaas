# 数据库诊断 Repo

[contracts.ts](contracts.ts) 唯一声明 `DatabaseInspectorRepo`：提供发现的只读查询能力及同会话执行计划诊断。[client.ts](client.ts) 接收当前 D1 会话或延迟供应函数和时钟；元数据不获取 D1，实际读取与后续 EQP 共用一个会话。

[queries.ts](queries.ts) 自动收集各 Repo 的 `inspection.ts#databaseQueries`，从文件位置产生源码路径；声明及原生执行复用 [query](../../../runtime/storage/README.md)。[plans.ts](plans.ts) 仅对已捕获语句执行有预算的 EQP，不重复目标 SELECT。公开入口为 [index.ts](index.ts)。

发现路径基于共享模块根 `../../*/repository/inspection.ts`，元数据使用实际 workspace 源码位置。发现和 describe 不取得 D1，参数验证在资源供应前执行；[迁移发现回归](queries.test.ts)约束这些行为。

[领域服务](../../administration/database-inspector/README.md) 保留准入后的场景分派、图映射、纯计划解释、结果与诊断汇总。Billing / feature 读数继续调用原拥有者，不复制业务规则或伪造可用指标。[application](../../../composition/admin/database-inspector.ts) 延迟获取当前会话，并将同一个 Repo 供给读取与后续诊断。
