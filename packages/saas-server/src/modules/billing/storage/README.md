# Billing 存储声明

为 [Billing Repo](../repository/README.md) 提供金融事实、审计与恢复记录的唯一表声明。领域服务拥有支付、履约、余额和重放决定，Repo 拥有条件写入和同一 D1 batch。

| 文件 | 职责 |
| --- | --- |
| [billing-schema.ts](billing-schema.ts) | 收据、来源、grant、余额/bucket、操作/分配/账本，以及购买、支付事实、履约尝试和 commerce 请求 |
| [billing-review-schema.ts](billing-review-schema.ts) | 员工复核决定及幂等审计记录，与原始支付事实分开 |
| [billing-provider-fields.ts](billing-provider-fields.ts) | 查询与表达式索引共同使用的 provider JSON 字段路径 |

[基础 schema](../../../runtime/storage/schema.ts) 汇总表和关系；产品商业定义由应用 catalog 拥有，不从数据库声明派生。应用分别保留迁移历史，更改前读 [迁移指南](../../../../../../docs/data/migrations.md)。
