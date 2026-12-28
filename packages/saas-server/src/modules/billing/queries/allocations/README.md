# 操作分配查询

按精确用量操作分页读取分配及对应 bucket/grant 的存储事实，区分累计分配与实际消耗。

[管理资产控制台](../../../administration/billing/console/assets.ts) 通过 [queries 入口](../index.ts) 在实时 staff 授权后调用；本目录不从 bucket 历史余量推断当前可用余额。

| 路径 | 职责 |
| --- | --- |
| [contracts.ts](contracts.ts) | 操作子集合查询和分配结果 |
| [service.ts](service.ts) | 精确操作、bucket、grant 的分页关联读取 |

共享 scope/cursor 语义见 [queries](../README.md)，分配算法见 [Ledger](../../ledger/README.md)。
