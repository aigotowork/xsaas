# 客户密钥工作台组件

组合客户密钥条件、有效/历史结果、所选密钥审计和撤销反馈。

[服务端页面](<../screen.tsx>) 传入 query 与 workspace DTO；CustomerKeyWorkbench 使用父级 query helper 导航，撤销复用 [共享客户密钥弹窗](<../../_components/api-keys/README.md>)。

| 路径 | 职责 |
| --- | --- |
| [customer-key-workbench.tsx](<customer-key-workbench.tsx>) | 视图、筛选、所选密钥和撤销结果协调 |
| [customer-key-filters.tsx](<customer-key-filters.tsx>) | 用户、工作区、状态与关键词条件 |
| [customer-key-results.tsx](<customer-key-results.tsx>) | 结果、来源对象链接和分页 |
| [customer-key-audit.tsx](<customer-key-audit.tsx>) | 所选密钥审计及事件详情 |
| [customer-key-workbench.test.tsx](<customer-key-workbench.test.tsx>) | 工作台呈现、状态和撤销入口回归 |

调整数据合同读 [账号管理服务](<../../../../../saas-server/src/modules/account/administration/README.md>)；区域布局见 [工作台布局](<../_layouts/README.md>)。
