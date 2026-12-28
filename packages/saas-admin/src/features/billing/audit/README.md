# 计费事件审计

提供按操作者、动作、来源和对象调查计费过程事件的管理页面。

`page.tsx` 调用 `readAdminBillingAudit`，复用父级 `_workbench` 的窗口筛选、事件表格和游标导航。

| 路径 | 职责 |
| --- | --- |
| [screen.tsx](<screen.tsx>) | 读取并显示按事件粒度组织的过程审计。 |
| [reviews/](<reviews/README.md>) | 单独查询持久化的人工复核决定。 |

理解事件与复核记录的不同用途见 [后台计费设计](<../../../../../../docs/billing/administration.md>)。
