# 结账折扣准入

预览并保存原始折扣报价，在供应商操作前固定 Checkout 的目标、操作者、条款和请求身份。

[Promotion 装配](../../../../composition/promotion/index.ts) 组合本服务，Billing native Checkout 和 Teams legacy 订阅命令消费它；已有收据优先于当前活动/出售状态读取。

| 路径 | 职责 |
| --- | --- |
| [index.ts](index.ts) | 准入、报价读取和 legacy Checkout 的命名出口 |
| [contracts.ts](contracts.ts) | 上下文、选择、快照、收据和 native/legacy 接口 |
| [policy.ts](policy.ts) | 活动/资源资格、折扣计算和 Stripe 参数的纯选择 |
| [service.ts](service.ts) | 共用预览选择器、持久准入及供应商对象关联 |
| [offers.ts](offers.ts) | 当前发布活动和已验证折扣资源的读取/校验 |
| [legacy.ts](legacy.ts) | 旧订阅 Checkout 的稳定身份与供应商恢复 |
| [legacy-product.ts](legacy-product.ts) | 旧套餐/周期映射到固定目录产品 |
| [tests/README.md](tests/README.md) | native/legacy、存储竞争与丢失关联恢复测试 |

资源生命周期见 [resources](../resources/README.md)，原始购买关联见 [Commerce](../../../billing/commerce/README.md)。

持久化契约及 SQL 见 [Promotion Repo](../../repository/discounts/checkout/README.md)；应用选择会话后注入，领域不读取 DB/binding。
