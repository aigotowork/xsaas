# 计费与商品输入

集中订阅、商品目录、资产管理与 Checkout 恢复输入。声明只负责表达和校验，权益、供应商协调及持久化仍由 Billing 服务拥有。

| 文件 | 职责 |
| --- | --- |
| [billing.schema.ts](billing.schema.ts) | 订阅、试用、套餐与附加项命令 |
| [billing-platform.schema.ts](billing-platform.schema.ts) | 平台商品结账和客户账单查询 |
| [billing-admin.schema.ts](billing-admin.schema.ts) | 后台资产调整、授权、重试及草稿输入 |
| [billing-checkout-recovery.ts](billing-checkout-recovery.ts) | 原始 Checkout 恢复输入 |
| [checkout-discount.schema.ts](checkout-discount.schema.ts) | 结账折扣引用与输入约束 |
| [catalog-console.schema.ts](catalog-console.schema.ts)、[catalog-content.schema.ts](catalog-content.schema.ts) | 商品规则查询与多语言说明 |
| [console/](console/README.md) | 资产、商业与异常工作台的有界 URL 查询 |

领域原生规则见 [Billing](../README.md)；响应表达在 [api schemas](../../api/schemas/README.md)，契约输入发现与字段规则见 [共享校验](../../../contracts/schemas/README.md)。
