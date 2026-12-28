# 供应商折扣资源

持久准备并验证 Coupon/PromotionCode，支持导入、同步、禁用及不确定写入恢复。

[折扣应用装配](../../../../composition/promotion/discounts.ts) 注入 D1、供应商、时钟和 ID；管理 wrapper 提供授权，Checkout 只使用已验证且满足活动条款的资源。

| 路径 | 职责 |
| --- | --- |
| [index.ts](index.ts) | 资源服务、provider 适配器与上下文读取出口 |
| [model.ts](model.ts) | Coupon/Code 条款、资源实体及状态的纯模型 |
| [contracts.ts](contracts.ts) | 条款、资源状态、存储/供应商端口和结果 |
| [limits.ts](limits.ts) | 资源字段与操作的统一上限 |
| [policy.ts](policy.ts) | 条款规范化、Coupon/Code 相容与快照可用性 |
| [service.ts](service.ts) | 原始操作收据、条件租约和供应商恢复编排 |
| [stripe.ts](stripe.ts) | 固定供应商 scope 的创建、读取、校验和禁用适配 |
| [context.ts](context.ts) | 加载管理可选商品、绑定和供应商上下文 |
| [service.test.ts](service.test.ts) | 原始收据、不确定响应及重试时间窗 |
| [service.fixture.ts](service.fixture.ts) | 合成持久行、供应商对象与响应丢失；断言不执行外部调用 |
| [stripe.test.ts](stripe.test.ts) | SDK 参数、真实条款形状与验证边界 |

实际折扣准入见 [checkout](../checkout/README.md)，后台能力见 [Admin Promotion](../../../administration/promotion/README.md)。

持久化契约及 SQL 见 [Promotion Repo](../../repository/discounts/resources/README.md)；应用选择会话后注入，领域不读取 DB/binding。
