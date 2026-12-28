---
schema: document
description: 注册归因、新人参与和打卡能力入口
links: [./onboarding.md, ./auth.md, ./check-ins.md, ../rewards.md]
---

# 新人、邀请与打卡

Engagement 拥有注册归因、新人礼包参与、有限周期参与和打卡。Auth 提供可信注册/验证事实，Core 原子准入并固定承诺，Rewards/Billing 负责资产履约。浏览器事件和 Analytics 数据不作为资格来源。

| 需要了解 | 文档 |
| --- | --- |
| 新人礼包、资格组合、进度和恢复 | [参与设计](onboarding.md) |
| 注册、验证与邀请码归因 | [Auth 与归因](auth.md) |
| 自然日及滚动打卡 | [打卡](check-ins.md) |
| 奖励 occurrence 与 Billing 履约 | [Rewards](../rewards.md) |

原生声明位于 [referrals](../../../packages/saas-server/src/modules/promotion/referrals/contracts.ts)、[onboarding](../../../packages/saas-server/src/modules/promotion/onboarding/contracts.ts) 和 [check-ins](../../../packages/saas-server/src/modules/promotion/check-ins/contracts.ts)。总接线、D1/浏览器验证与剩余限制见[Promotion 验证入口](../verification/README.md)。
