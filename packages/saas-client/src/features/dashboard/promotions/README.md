# 个人营销中心

展示本人的推荐、欢迎礼包、签到、兑换与奖励历史。

`PromotionsRoute` 通过原生 HTTP 契约读取本人概览，`PromotionScreen` 消费显式安全投影；交互控件提交签到与兑换，领域规则由 Promotion 拥有。

| 路径 | 职责 |
| --- | --- |
| [promotions-route.tsx](promotions-route.tsx) | 登录检查、独立游标解析与概览读取 |
| [promotion-screen.tsx](promotion-screen.tsx) | 组合推荐、礼包、参与与原始奖励状态 |
| [promotion-controls.tsx](promotion-controls.tsx) | 分享复制、签到与可重试兑换交互 |
| [promotion-screen.test.tsx](promotion-screen.test.tsx) | 核对原生结果与界面展示 |
| [layouts/](layouts/README.md) | 营销中心的响应式区域布局 |

继续阅读：[客户营销服务](../../../../../saas-server/src/modules/promotion/customer/README.md)；[玩法与设计](../../../../../../docs/promotion/README.md)。
