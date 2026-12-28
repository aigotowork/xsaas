# 履约查询路由

让管理员跨选定作用域查询履约执行事实，并进入原履约的调查与恢复界面。

`readConsoleFulfillments` 提供服务端分页；列表与详情复用共享 commerce 组件。

| 路径 | 职责 |
| --- | --- |
| [screen.tsx](<screen.tsx>) | 解析履约筛选，区分输入错误和读取失败，呈现查询结果。 |
| [[fulfillmentId]/](<[fulfillmentId]/README.md>) | 按原履约身份查看执行、尝试和重试入口。 |

列表与详情组件见 [商业记录界面](<../_components/commerce/README.md>)。
