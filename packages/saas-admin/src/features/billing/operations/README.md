# 计费用量操作路由

提供平台级用量操作搜索和单次操作的分配、过程事件与账本证据。

管理资产服务解析作用域并读取操作投影；组件接收服务端分页数据，后台侧栏链接集合入口。

| 路径 | 职责 |
| --- | --- |
| [screen.tsx](<screen.tsx>) | 解析 URL 查询并读取操作集合。 |
| [_components/](<_components/README.md>) | 操作筛选列表与详情证据呈现。 |
| [[operationId]/](<[operationId]/README.md>) | 平台作用域的原操作详情。 |

数据读取见 [管理资产服务](<../../../../../saas-server/src/modules/administration/billing/console/assets.ts>)；查询导航见 [资产查询导航](<../../../../../saas-server/src/modules/administration/billing/console/assets-navigation.ts>)。
