# 原始 Checkout 恢复

为后台保留精确的原始 Checkout 恢复命令，并在实时授权后检查或恢复原始链接。

计费管理页面和[私有计费 router](../../../../runtime/http/browser/operations/admin-billing.ts)调用这里；实际支付状态和恢复规则交给 Billing commerce。

| 路径 | 职责 |
| --- | --- |
| [draft.ts](<draft.ts>) | 按安装、管理员和精确目标保存/校验浏览器恢复草稿 |
| [service.ts](<service.ts>) | 本地读取、显式供应商检查及原始链接恢复门面 |
| [draft.test.ts](<draft.test.ts>)、[request.test.ts](<request.test.ts>)、[service.test.ts](<service.test.ts>) | 草稿身份、命令重试和服务授权边界 |

命令声明见[recovery schema](../../../billing/schemas/billing-checkout-recovery.ts)，原生恢复能力见[Billing commerce](../../../billing/commerce/README.md)。
