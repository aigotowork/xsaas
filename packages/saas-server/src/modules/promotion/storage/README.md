# Promotion 存储声明

[promotion-schema.ts](promotion-schema.ts) 为 [Promotion Repo](../repository/README.md) 提供活动/不可变版本、参与/奖励、邀请码与入组、折扣资源/结账准入及推荐支付恢复记录。它也保存可信支付观察快照和按买家/provider 范围推进的历史扫描状态。

[Promotion](../README.md) 拥有营销承诺、归因和恢复决定，Billing 继续拥有资金与资产事实。表声明不调用 provider 或自行提交多领域写入；原生 Repo 保留同一 receipt/CAS batch 的语义。

[基础 schema](../../../runtime/storage/schema.ts) 聚合声明与关系供应用选择，商业条款仍属于应用 catalog。变更存储进入 [各应用迁移流程](../../../../../../docs/data/migrations.md)，不得重排或重新生成既有历史。
