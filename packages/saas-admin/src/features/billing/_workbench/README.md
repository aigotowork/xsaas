# 计费异常与复核组件

供计费首页、审计列表和复核详情组合异常调查与持久化人工决定。

页面负责管理员准入和服务读取；这些组件复用 workbench 查询格式、复核 schema 与 `recordBillingReviewAction`。

| 路径 | 职责 |
| --- | --- |
| [filters.tsx](<filters.tsx>) | 异常、事件和复核的 URL 筛选与 UTC 窗口。 |
| [page-tools.tsx](<page-tools.tsx>) | 保留已解析窗口并生成 keyset 游标链接。 |
| [workbench-results.tsx](<workbench-results.tsx>) | 结果工具栏、查询依据披露和可处理的销售阻塞列表。 |
| [tables.tsx](<tables.tsx>) | 异常、事件、复核表格及原对象和读取错误展示。 |
| [review-form.tsx](<review-form.tsx>) | 携带稳定请求身份记录人工决定和原因。 |

服务读取见 [workbench 服务](<../../../../../saas-server/src/modules/administration/billing/console/workbench.ts>)；页面入口见 [计费路由](<../README.md>)。
