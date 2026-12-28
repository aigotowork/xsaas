# 通信输入边界

集中保存 Email、Notifications 和 Feedback 共同消费的输入 schemas。每个领域继续拥有自己的接受、投递、收件人、恢复与持久化语义；此目录不提供聚合通信服务。

| 子目录 | 职责 |
| --- | --- |
| [schemas](schemas/README.md) | 邮件命令/事件/收件箱、通知发布和反馈/联系输入 |

[契约](../../contracts/README.md) 与表单复用这些声明，[通信装配](../../composition/communications/README.md) 选择实际服务与平台。修改跨通信行为前从 [通信模型](../../../../../docs/communications/README.md) 进入，不在 schema 中复制发送规则。
