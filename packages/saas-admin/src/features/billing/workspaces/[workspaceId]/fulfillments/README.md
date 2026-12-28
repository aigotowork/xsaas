# 工作区履约路径

为工作区历史中的履约记录保留上下文深链。

此层把 workspaceId 与原履约 ID 组合；叶子复用全局履约调查，并传入工作区、资源和返回范围。

| 路径 | 职责 |
| --- | --- |
| [[fulfillmentId]/](<[fulfillmentId]/README.md>) | 约束作用域并打开具体履约。 |

全局履约查询入口见 [履约集合](<../../../fulfillments/README.md>)。
