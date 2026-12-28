# 折扣持久化

为 Promotion 折扣领域提供查询和条件写；应用注入会话，领域保留 provider 调用顺序。

| 路径 | 职责 |
| --- | --- |
| [checkout/](checkout/README.md) | 原始准入、使用量、唯一关联和报价事实 |
| [resources/](resources/README.md) | Coupon/Code 资源、原始命令及条件租约 |

公开接口见 [Repo 入口](../index.ts)，业务见 [Discounts](../../discounts/README.md)。
