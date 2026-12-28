---
schema: document
description: Promotion Core 的职责、入口与详细设计导航
links: [./admission.md, ./campaigns.md, ./codes.md]
---

# Promotion Core

Core 拥有活动版本、可信资格、领取身份、兑换码以及 D1 名额与预算准入。Engagement 和 Commerce 提供可信来源，Core 固定并原子记录领取承诺；Rewards/Billing 随后履约。用户与管理员界面经授权服务调用，不直接访问 D1 store。

| 需要了解 | 文档 |
| --- | --- |
| 准入、版本、身份、预算和恢复模型 | [领取与准入设计](admission.md) |
| 活动草稿、发布与生命周期操作 | [活动](campaigns.md) |
| 兑换码批次和领取路径 | [兑换码](codes.md) |

精确接口见 [Core contracts](../../../packages/saas-server/src/modules/promotion/contracts.ts) 与各能力原生 contracts；跨域协作见[Promotion 架构](../architecture.md)。当前实现及验证状态见[Promotion 验证入口](../verification/README.md)。
