# 分析外部适配

将分析端口接到调度 Queue 与 Measurement Protocol。

[分析应用](../../../composition/analytics/README.md)提供 fetch 和 Queue；D1 持久化由独立的 [Analytics Repo](../repository/README.md) 拥有。

| 路径 | 职责 |
| --- | --- |
| [measurement-protocol.ts](<measurement-protocol.ts>) | 以注入 fetch 发送固定请求并保留远端不确定性 |
| [queue.ts](<queue.ts>) | 把 outbox record ID 批量送入调度消息 |
| [tests/README.md](<tests/README.md>) | Measurement Protocol 请求及敏感错误边界验证 |

分析服务依赖见[server ports](../server/ports.ts)，交付状态策略见[policy](../policy/index.ts)。
