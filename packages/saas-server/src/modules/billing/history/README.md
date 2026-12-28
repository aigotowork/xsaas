# 客户计费历史

提供客户摘要、用量、时间线、购买和履约的安全投影，屏蔽内部操作者、执行证据和请求细节。

由父级 [Billing 服务](../service.ts) 暴露，经授权后读取 Entitlements、Ledger、Commerce 和 Fulfillment；停止收款仍保留已授权的本地资产与历史。

| 路径 | 职责 |
| --- | --- |
| [contracts.ts](contracts.ts) | 客户用量/摘要/时间线协议和安全记录映射 |
| [service.ts](service.ts) | 客户历史查询及安全投影编排 |
| [service.test.ts](service.test.ts) | 收款关闭时的本地读、字段隔离及授权优先 |

原始购买金额投影见 [orders](../commerce/orders/README.md)，staff 事实集合见 [queries](../queries/README.md)。
