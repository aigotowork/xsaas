# 营销原生输入校验

定义有界活动条款、管理命令和兑换码批次输入，并复用领域规则验证组合。

营销服务与上层 browser/API schema 消费这些原生输入；活动奖励、签到周期和付款推荐规则由 Promotion 拥有。

| 路径 | 职责 |
| --- | --- |
| [campaign.ts](<campaign.ts>) | 活动版本、条件、规则、奖励排期和发布命令 |
| [code.ts](<code.ts>) | 兑换批次、代码查询/停用、预览与兑换命令 |
| [promotion-admin.ts](promotion-admin.ts) | 员工活动、奖励、供应商资源与兑换码组合输入 |
| [promotion-customer.ts](promotion-customer.ts) | 客户活动、奖励、兑换与推荐查询/命令输入 |
| [referral.schema.ts](referral.schema.ts) | 注册表单与服务共用的推荐码输入 |

规则来源见[Promotion](../README.md)，管理与客户组合输入见[promotion-admin](promotion-admin.ts)和[promotion-customer](promotion-customer.ts)。
