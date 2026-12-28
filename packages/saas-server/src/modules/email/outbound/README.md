# 邮件发送与投递观察

拥有持久发送意图、事务邮件映射、工作派发和供应商事件投影。父级[邮件服务](../service.ts)组合这些私有实现；应用注入 D1、私有对象存储、传输、身份投影、模板渲染与时钟。

| 文件 | 职责 |
| --- | --- |
| [service.ts](service.ts) | 发送 / 回复 / 事务邮件接纳及原请求恢复 |
| [send.ts](send.ts) | 持久尝试认领、一次传输与结果落盘 |
| [cloudflare.ts](cloudflare.ts)、[local.ts](local.ts) | Email Sending 适配、结果分类与本地模拟日志 |
| [events.ts](events.ts) | 接收供应商投递事件并投影到邮件状态 |
| [activity.ts](activity.ts) | 不含正文的发送活动、收据和尝试读取 |
| [transactional.ts](transactional.ts)、[templates.tsx](templates.tsx) | 认证 / 团队 / 封禁通知映射及本地化模板渲染 |
| [legacy.ts](legacy.ts) | 旧工作消息接纳，保留原生证明、请求键和绝对期限 |

持久化查询和原子发送 claim 由应用注入的 [Email Repo](../repository/README.md) 实现；收据映射由 [receipt.ts](../receipt.ts) 负责，存储失败通过 [errors.ts](../errors.ts) 映射，调用顺序由本目录服务保留。

提交、平台接收与实际投递是不同事实，精确定义见[邮件设计](../../../../../../docs/communications/email.md)与 [contracts.ts](../contracts.ts)；聚焦回归入口见 [outbound tests](../tests/outbound/README.md)。
