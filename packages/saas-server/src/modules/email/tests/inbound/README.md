# 入站邮件回归

验证 [inbound](../../inbound/README.md) 的持久接收、MIME 预算和 Cloudflare Routing 行为，使用父级[依赖辅助](../dependencies.ts)隔离存储与工作唤醒。

| 文件 | 职责 |
| --- | --- |
| [ingest.test.ts](ingest.test.ts) | R2 失败或未确认写入时不能创建 D1 收据 |
| [parsed.test.ts](parsed.test.ts) | 字节上限、单次流消费、MIME 正文 / 附件与联系人歧义 |
| [worker.test.ts](worker.test.ts) | Routing 等待持久接收及错误拒绝映射 |

原生边界见 [EmailReceiver](../../contracts.ts)，生命周期语义见[邮件设计](../../../../../../../docs/communications/email.md)。
