# 账单恢复聚焦验证

由根 unit 配置发现的失败/恢复模型测试，消费父级恢复逻辑和模拟 provider 回复；不产生真实 Sandbox 执行证据。

| 文件 | 职责 |
| --- | --- |
| [fixture.ts](fixture.ts) | 已接受续费与后续账单的共同测试数据 |
| [model.test.ts](model.test.ts) | 计划边界与账单证据选择 |
| [provider.test.ts](provider.test.ts) | provider 命令、重试及归属约束 |
| [native.test.ts](native.test.ts) | 原生财务/奖励证据保持 |
| [native.fixture.ts](native.fixture.ts) | 共享第三张账单、原始 Repo 事件列与临时路径清理 |
| [journey.test.ts](journey.test.ts) | 签名原生请求、原事件重放与归属清理的模拟旅程 |
| [replay.test.ts](replay.test.ts) | 原事件、本地目标与签名重放限制 |

修改场景从[父级验收模型](../README.md)进入；真实执行的范围见[Sandbox 指南](../../../../../../../docs/promotion/verification/stripe-sandbox.md)。
