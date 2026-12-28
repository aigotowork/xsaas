# 工作区资产查询

查找工作区、列出持久来源 grant，并读取精确客户目标的当前权益与可花余额。

[管理资产控制台](../../../administration/billing/console/assets.ts) 经实时 staff 授权后调用；集合是存储事实，getCurrentAssets 则有意复用 Entitlements 的目标级恢复行为。

| 路径 | 职责 |
| --- | --- |
| [contracts.ts](contracts.ts) | 工作区目录查询、当前资产与结果形状 |
| [service.ts](service.ts) | 工作区搜索、来源 grant 分页和精确当前资产摘要 |

不要将精确资产恢复放入平台集合循环；集合语义见 [queries](../README.md)，有效权益见 [Entitlements](../../entitlements/README.md)。
