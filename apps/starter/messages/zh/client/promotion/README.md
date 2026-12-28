# 简体中文营销消息

为管理后台营销工作区和客户 promotions 页面提供 `Client.Promotion.*` 文案；账单结账与订单详情也消费客户 namespace。奖励资格与发放由 [Promotion](../../../../../../packages/saas-server/src/modules/promotion/README.md)和 Billing 拥有。

| 路径 | 职责 |
| --- | --- |
| [admin.json](admin.json) | 活动、规则、兑换码、Stripe 折扣资源和奖励恢复的管理文案 |
| [customer.json](customer.json) | 客户推荐、入门奖励、签到、兑换及结账/订单反馈 |

消息入口与 provider 范围见 [i18n 运行时](../../../../../../packages/i18n/src/README.md)；改键名、ICU 参数或翻译前读 [翻译审阅](../../../../../../docs/i18n/translation-review.md)。
