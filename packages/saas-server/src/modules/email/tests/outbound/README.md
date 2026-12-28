# 出站邮件回归

验证 [outbound](../../outbound/README.md) 的供应商接收证据、旧消息恢复、模板和头部处理。测试用显式传输 / 身份替身和本地渲染器，不向真实收件人发信。

| 文件 | 职责 |
| --- | --- |
| [cloudflare.test.ts](cloudflare.test.ts) | 本地模拟、供应商 message ID 与拒绝 / 未知结果分类 |
| [legacy.test.ts](legacy.test.ts) | 原请求键、原生证明和绝对期限的恢复边界 |
| [service.test.ts](service.test.ts) | 回复线程头部注入过滤和收件人掩码 |
| [templates.test.ts](templates.test.ts) | 事务模板转义、语言目录和默认语言回退 |

共用依赖见 [dependencies.ts](../dependencies.ts)；接纳与投递的精确定义见 [Email contracts](../../contracts.ts)。
