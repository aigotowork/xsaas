# 管理订阅查询

向管理员展示按来源区分的原生订阅与历史团队订阅记录。

后台侧栏链接本页；`readConsoleSubscriptions` 查询实际记录，共享 commerce 集合组件负责筛选、结果和游标呈现。

| 路径 | 职责 |
| --- | --- |
| [screen.tsx](<screen.tsx>) | 授权并解析订阅条件，呈现成功结果或输入/读取错误。 |

来源差异与关系展示见 [订阅表格](<../_components/commerce/subscriptions-table.tsx>)；服务入口见 [商业查询服务](<../../../../../saas-server/src/modules/administration/billing/console/commerce.ts>)。
