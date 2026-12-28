# Notifications 注入回归

验证通知发布、请求恢复和个人读取的服务语义。局部 Repo、身份与时钟替身由测试构造，保持应用实例互相独立。

| 文件 | 职责 |
| --- | --- |
| [service.test.ts](service.test.ts) | 保留请求重放、改文冲突、丢响应恢复、存储拒绝与异常、Feedback 固定绑定和个人语言选择 |

被测能力见 [Notifications](../README.md)，端口保证见 [NotificationRepo](../repository/contracts.ts)；真实原子性、资格与收据场景见[集成测试](../../../../../../tests/integration/notifications.test.ts)。
