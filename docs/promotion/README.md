---
schema: document
status: active
description: Promotion架构、接口调用、运营玩法与配置文档统一入口。
links: [design.md, ../../.controller/promotion/controller.md]
---

# Promotion 促销与用户激励

> [文档地图](../README.md)

目标是让模板使用者在同一个后台配置获客、转化与留存活动：新用户礼包、邀请注册、付费返积分、权益兑换、Stripe折扣及打卡奖励。奖励复用Billing权益包和账本，运营不需要日常到Stripe手动创建优惠对象。

各领域已有原生服务、运营/客户页面及机器接口源码，正在完成统一接线和验收；定向测试结果与尚未执行的D1/浏览器/provider验证分别记录。默认关闭新参与，参考包不会自动启用活动；迁移只生成并审阅，未应用或部署。

## 阅读顺序

1. [整体模型](design.md)：边界、对象、政策与当前基础能力。
2. [架构、契约与流程](./architecture.md)：领域责任、原生接口、跨域调用与一致性证明。
3. [统一玩法说明](playbooks/README.md)和[配置手册](./playbooks/configuration.md)：从具体业务玩法选择真实配置与包。
4. [总控与领域职责](../../.controller/promotion/controller.md)：实现入口、写入范围、当前负责者与接线。
5. [系统性验证](./verification/README.md)和[可运行场景目录](./verification/scenarios.md)：状态迁移、单元覆盖缺口、Client/D1集成及Playwright证据。

## 领域与运营入口

| 需要了解 | 文档 |
| --- | --- |
| 活动、领取、预算与权益码 | [Core](core/README.md)、[活动生命周期](core/campaigns.md)、[兑换码](core/codes.md) |
| 注册、邀请和欢迎礼包 | [Engagement](engagement/README.md)、[Auth与归因](engagement/auth.md)、[签到规则](engagement/check-ins.md) |
| 固定包、周期、到期与冲正 | [Rewards](./rewards.md) |
| Stripe优惠与两种结账 | [Commerce](commerce/README.md)、[Coupon与PromotionCode](commerce/resources.md) |
| 真实付款、退款和订单优惠 | [付款事实](commerce/facts.md)、[订单查询](commerce/orders.md) |
| 后台、客户中心与API权限 | [Surfaces](./surfaces.md) |

运营入口为 `/admin/promotions`，客户入口为 `/dashboard/promotions`；公共API只允许本人查看、签到及兑换，管理资源通过独立admin API/MCP。菜单已接入，public/admin客户端已分别生成；真实页面与跨域路径仍随总整合验收。

完整场景：[欢迎礼包](./playbooks/welcome-gifts.md)、[有限周期礼包](./playbooks/recurring-gifts.md)、[邀请与返积分](./playbooks/referrals-and-rebates.md)、[权益兑换码](./playbooks/redemption-codes.md)、[打卡](./playbooks/check-ins.md)、[黑五及Stripe折扣码](./playbooks/stripe-discounts.md)。每篇均给出字段、运营步骤、用户结果、组合约束与恢复方法。

## 共同约定

用户身份、推广归因、权益受益者和银行卡实际付款人分别表达。活动版本固定参与条款；新人礼包不要求邀请码。活动准入时间、折扣持续时间、礼包发放周期和每笔积分有效期独立配置。关闭新参与保留历史查询、已承诺履约与恢复。示例不自动启用或发放。

玩法文档写清目标、条件、配置位置/完整字段示例、权益包选择、前后台步骤、预期结果、叠加规则、例外与核对方法；具体可执行例子随原生schema稳定更新，避免维护另一套不可执行契约。
