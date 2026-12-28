# 管理用量操作查询

读取操作集合与精确详情，保留预留上界、实际用量、预留费用和结算费用的不同含义。

[管理资产控制台](../../../administration/billing/console/assets.ts) 经实时 staff 授权后调用；SQL 筛选先于分页，详情按原始固定 meter 解释操作。

| 路径 | 职责 |
| --- | --- |
| [contracts.ts](contracts.ts) | 列表条件、精确操作定位和详情结果 |
| [service.ts](service.ts) | 有界操作查询、行映射和固定 meter 详情读取 |

分配子集合见 [allocations](../allocations/README.md)，执行状态与写入归 [Ledger](../../ledger/README.md)。
