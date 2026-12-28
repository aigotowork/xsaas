# Feedback 规则与服务回归

验证不可变提交、处理状态和持久联系意图。通过注入 Repo、权限、时钟及 Email / Notifications 通道能力测试服务实例，真实数据库仲裁留给集成层。

| 文件 | 职责 |
| --- | --- |
| [rules.test.ts](rules.test.ts) | 输入归一化、幂等比较、目标选择与处理修订判断 |
| [service.test.ts](service.test.ts) | 先授权、限流 / 挑战失败、并发赢家、固定目标和丢响应恢复 |

被测能力见 [Feedback](../README.md)、[Service contracts](../contracts.ts) 与 [Repo contract](../repository/contracts.ts)；真实通道 / D1 场景见[集成测试](../../../../../../tests/integration/feedback-flow.test.ts)。
