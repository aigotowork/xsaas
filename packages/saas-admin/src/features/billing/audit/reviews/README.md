# 人工复核审计

查询管理员已经记录的复核决定、原因、操作者和结果。

由计费首页与事件审计链接进入；通过 `readAdminBillingReviews` 读取，使用父级 `_workbench` 的复核表格和分页工具。

| 路径 | 职责 |
| --- | --- |
| [screen.tsx](<screen.tsx>) | 解析复核窗口、读取分页结果并链接回原复核对象。 |

修改读取或筛选约定见 [workbench 服务](<../../../../../../saas-server/src/modules/administration/billing/console/workbench.ts>) 与 [查询解析](<../../../../../../saas-server/src/modules/administration/billing/console/workbench-query.ts>)。
