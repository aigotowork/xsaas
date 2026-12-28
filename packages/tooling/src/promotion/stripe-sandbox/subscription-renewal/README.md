# 原订阅续费验收

为 Sandbox E2E 提供原生订阅归属、test clock、独立续费付款与推荐奖励的核验；runner 通过隔离 fixture 接入本地 Worker。

| 路径 | 职责 |
| --- | --- |
| [provider.ts](provider.ts) 与对应测试 | 原订阅 clock 准备、附着、推进和 provider 读取 |
| [evidence.ts](evidence.ts) 与对应测试 | 原订阅、账单付款、事件及原生财务证据 |
| [native-clock.ts](native-clock.ts) 与对应测试 | 在已证实 provider 时间调用原生恢复/发放服务 |
| [overlay.ts](overlay.ts) 与对应测试 | 签名命令认证和本地派发 |
| [fixtures.ts](fixtures.ts) | 聚焦测试使用的模拟 Stripe/原生数据 |
| [integration/](integration/README.md) | 隔离 fixture 安装、加载、清理与可续接的 clock 步骤 |
| [overlay/](overlay/README.md) | Node 安全的 wrapper 源生成与 authority 声明 |
| `.inbox/` | 续费验收反馈，不作为执行输入 |

[账单恢复](../invoice-recovery/README.md)在同一原订阅证据上继续实验。真实运行条件见[Sandbox 指南](../../../../../../docs/promotion/verification/stripe-sandbox.md)。
