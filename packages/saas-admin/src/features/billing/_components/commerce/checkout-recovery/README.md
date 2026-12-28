# Checkout 关联恢复界面

在购买详情中查看本地 Checkout 关联，显式检查供应商 Session，并提交原关联的恢复命令。

由购买详情装配 `CheckoutRecoveryBlock`；通过生成的管理员 Actions 读取、检查和恢复，命令草稿规则复用 [恢复草稿逻辑](<../../../../../../../saas-server/src/modules/administration/billing/checkout-recovery/draft.ts>)。

| 路径 | 职责 |
| --- | --- |
| [block.tsx](<block.tsx>) | 协调本地关联、显式供应商检查及恢复后的重读。 |
| [form.tsx](<form.tsx>) | 保存原因与请求身份，保留结果未知时可重放的草稿。 |
| [inspection.tsx](<inspection.tsx>) | 呈现检查范围和具体 Session 观察。 |
| [view.test.tsx](<view.test.tsx>) | 覆盖本地化展示与服务端渲染不触发供应商调用。 |

购买端组合见 [购买详情入口](<../../../purchases/[purchaseId]/screen.tsx>)；数据声明见 [恢复契约](<../../../../../../../saas-server/src/modules/billing/commerce/recovery/contracts.ts>)。
