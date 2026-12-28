# 客户营销 HTTP 操作

把客户活动、签到、兑换、奖励和概览操作映射到营销服务，并统一响应中的领域事实。

[promotion 契约](../../../../contracts/public/promotion.ts)绑定 index router；管理营销和计费接口也复用本目录的响应映射。

| 路径 | 职责 |
| --- | --- |
| [index.ts](<index.ts>) | 客户营销 router |
| [promotion-response.ts](<promotion-response.ts>) | 活动、奖励、领取和概览的 wire 映射 |
| [promotion-order-response.ts](<promotion-order-response.ts>) | 购买订单事实映射 |
| [promotion.test.ts](<promotion.test.ts>)、[promotion-response.test.ts](<promotion-response.test.ts>)、[promotion-order-response.test.ts](<promotion-order-response.test.ts>) | 客户操作及响应投影验证 |

服务装配见[营销应用](../../../../composition/promotion/README.md)，输出声明见[API schema](../../../../modules/api/schemas/README.md)。
