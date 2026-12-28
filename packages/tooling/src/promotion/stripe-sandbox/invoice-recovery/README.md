# 后续账单失败与恢复验收

在已核验的原订阅续费基础上，组织第三张账单的失败、恢复和事件重放；由 E2E 的 Sandbox 续费旅程调用，保留原始续费与奖励证据。

| 路径 | 职责 |
| --- | --- |
| [plan.ts](plan.ts) | 将实验绑定到已接受订阅和不可变 provider 命令 |
| [provider.ts](provider.ts) | 原 clock/订阅/账单操作及命令日志 |
| [journey.ts](journey.ts) | 组织 provider、原生服务与浏览器观察步骤 |
| [evidence.ts](evidence.ts)、[native-evidence.ts](native-evidence.ts) | 核对 provider 账单事实与原生财务、奖励不变量 |
| [native.ts](native.ts) | 在签名本地夹具中调用原生恢复与发放能力 |
| [replay.ts](replay.ts) | 取回原始事件后向本地签名 webhook 重放 |
| [checks/](checks/README.md) | 计划、provider、原生证据和重放的聚焦回归 |

原订阅 lineage 与 overlay 来自[续费工具](../subscription-renewal/README.md)；执行和证据要求见[Sandbox 指南](../../../../../../docs/promotion/verification/stripe-sandbox.md)。
