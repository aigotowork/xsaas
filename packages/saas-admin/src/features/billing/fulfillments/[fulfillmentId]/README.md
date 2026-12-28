# 平台履约详情入口

从全局查询、购买明细或复核队列打开具体履约。

本页把履约 ID、查询上下文和当前路径交给共享 `FulfillmentInvestigation`，由它完成授权与读取。

| 路径 | 职责 |
| --- | --- |
| [screen.tsx](<screen.tsx>) | 将平台级深链接入原履约调查组件。 |

尝试分页、错误处理和恢复入口见 [共享履约调查](<../../_components/commerce/fulfillment-investigation.tsx>)。
