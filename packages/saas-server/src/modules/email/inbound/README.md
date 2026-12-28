# 邮件接收与解析

实现平台支持邮箱的原始收件和异步 MIME 解析。父级[邮件服务](../service.ts)组合接收 / worker 能力，Routing 适配把一次性原始流交给接收器；对象存储、D1、工作唤醒和时钟均从依赖提供。

| 文件 | 职责 |
| --- | --- |
| [worker.ts](worker.ts) | 将 Cloudflare Routing 消息映射为接收调用及 SMTP 拒绝 |
| [ingest.ts](ingest.ts) | 收件地址校验、原始对象持久化、去重与 D1 收据 |
| [raw.ts](raw.ts) | 单次读取原始字节、执行大小上限并计算指纹 |
| [parse.ts](parse.ts) | 后台解析任务与正文 / 附件代际写入 |
| [parsed.ts](parsed.ts) | 有界 MIME 解读、联系人兼容性和正文 / 附件投影 |

原生接收 / worker 能力见 [contracts.ts](../contracts.ts)，对应回归见 [inbound tests](../tests/inbound/README.md)；生命周期和身份边界见[邮件设计](../../../../../../docs/communications/email.md)。
