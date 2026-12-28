# 用量操作界面

为平台操作路由和工作区上下文详情呈现真实用量与资金来源。

路由通过管理资产服务取得数据；列表把筛选写回站点 URL，详情分别消费 allocations、events 和 ledger 的分页结果。

| 路径 | 职责 |
| --- | --- |
| [operations-console.tsx](<operations-console.tsx>) | 展示操作列表、作用域筛选、预留/实际用量和游标导航。 |
| [operation-detail-console.tsx](<operation-detail-console.tsx>) | 解释固定定价与扣款来源，并分别分页展示分配、事件和账本。 |

查询入口与返回路径规则见 [资产导航](<../../../../../../saas-server/src/modules/administration/billing/console/assets-navigation.ts>)；业务含义见 [后台计费设计](<../../../../../../../docs/billing/administration.md>)。

## Component scenarios

[Usage operation evidence](<operations.stories.tsx>) contrasts unknown actual usage/reserved debit with settled actual debit and tests independent allocation/event/ledger cursors plus retained back context. Synthetic [native fixtures](<../../_components/scenarios/billing.fixture.ts>) supply real production components; no adapter execution or financial mutation occurs.
