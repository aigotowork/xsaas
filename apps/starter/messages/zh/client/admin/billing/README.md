# 简体中文账单控制台消息

保存 `Client.Admin.Billing` 下拆出的控制台 namespace，分别由对应账单页面及后台侧栏消费。基础标签仍在 [父级 billing.json](../billing.json)，领域规则由 [Billing](../../../../../../../packages/saas-server/src/modules/billing/README.md)拥有。

| 路径 | 职责 |
| --- | --- |
| [assets-console.json](assets-console.json) | 工作区资产查询、积分余额与消费记录 |
| [catalog-console.json](catalog-console.json) | 目录集合、固定版本、草稿预览与供应商绑定界面 |
| [commerce-console.json](commerce-console.json) | 购买、订阅、履约列表与明细 |
| [console-common.json](console-common.json) | 后台账单导航的共用名称 |
| [workbench-console.json](workbench-console.json) | 异常工作台的筛选、证据、工作人员决策和审计记录 |

消息入口与 provider 范围见 [i18n 运行时](../../../../../../../packages/i18n/src/README.md)；改键名、ICU 参数或翻译前读 [翻译审阅](../../../../../../../docs/i18n/translation-review.md)。
