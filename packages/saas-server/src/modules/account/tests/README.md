# 账户规则与资料测试

覆盖账户封禁纯规则、资料修改和语言偏好写入的服务边界。

测试通过注入访问、存储和提交后效果验证 Account；同级测试之外，父目录还保留恢复和会话的专题测试。

| 路径 | 职责 |
| --- | --- |
| [ban.test.ts](ban.test.ts) | Date/序列化封禁时间和稳定拒绝语义 |
| [profile.test.ts](profile.test.ts) | 认证身份、持久化结果、语言偏好与提交后效果隔离 |

改资料流程看 [profile.ts](../profile.ts)，改封禁判定看 [ban.ts](../ban.ts)；能力入口见 [Account](../README.md)。
