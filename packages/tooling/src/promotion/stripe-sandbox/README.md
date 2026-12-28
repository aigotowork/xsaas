# Stripe Sandbox 验收工具

为隔离临时项目编排真实 Stripe 测试账户、浏览器旅程、事件核验与清理。`run.mjs` 协调 listener、目录 fixture 和 E2E；领域能力仍调用应用原生服务。

| 路径 | 职责 |
| --- | --- |
| [run.mjs](run.mjs) | opt-in、隔离检查、准备、浏览器观察与有序收尾编排 |
| [child-inputs.mjs](child-inputs.mjs) | runner 与恢复操作共用的实际子程序路径；纯计划不触发付款或构建 |
| [run-process.mjs](run-process.mjs)、[run-process.test.mjs](run-process.test.mjs) | 有界子进程输出、listener 捕获与进程回收；只用本地子进程验证 |
| [run-evidence.mjs](run-evidence.mjs) | 私有 listener/付款证据文件及持续观察的原子发布 |
| [run-cleanup.mjs](run-cleanup.mjs)、[run-cleanup.test.mjs](run-cleanup.test.mjs) | 仅清理原始归属的 Session/订阅，保留不完整结果；测试不访问 provider |
| [manifest.mjs](manifest.mjs)、`manifest.d.mts`、`manifest.test.mjs` | SDK/账户/价格约束、输入契约和事件证据 |
| [catalog-fixture.mjs](catalog-fixture.mjs) | 临时项目中的目录 fixture 准备与恢复 |
| [inspect-events.mjs](inspect-events.mjs) | 原始事件、listener 和付款结果核对 |
| [isolation/](isolation/README.md) | 临时项目的路径归属规则 |
| [checkout-recovery/](checkout-recovery/README.md) | Checkout 创建结果丢失与原链接恢复 |
| [referral-payments/](referral-payments/README.md) | 推荐支付、退款与原生财务检查点 |
| [subscription-renewal/](subscription-renewal/README.md) | 原订阅续费、test clock 与本地 overlay |
| [invoice-recovery/](invoice-recovery/README.md) | 后续账单失败、恢复和事件重放 |
| `.inbox/` | 本工具的待处理反馈，不参与执行 |

执行条件、外部副作用与证据矩阵见[Sandbox 指南](../../../../../docs/promotion/verification/stripe-sandbox.md)；该入口不替代普通 E2E。

当前手工操作入口是 `pnpm app --app <id> stripe:sandbox --project-dir …`，须使用对应应用的隔离目标；根 `pnpm stripe:sandbox` 明确选择 Starter。现有 opt-in、凭据、隔离和付款/清理校验保持。命令与子进程输入计划由真实 runner 共用，分析仅消费该计划，不执行外部操作。
