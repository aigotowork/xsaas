# 后台共享业务组件

供后台路由组合控制台外壳、身份与工作区管理及凭据操作；页面专用组件仍在各页面目录。

[后台布局](<../../app.tsx>) 使用 AdminShell；[后台首页](<../screen.tsx>) 使用用户表格。用户与团队详情共用凭据台账、成员移除和展示单元。

| 路径 | 职责 |
| --- | --- |
| [admin-sidebar.tsx](<admin-sidebar.tsx>) | 外壳组合、领域菜单与部署能力可见性 |
| [admin-api-keys-ledger.tsx](<admin-api-keys-ledger.tsx>) | 用户和团队详情共用的客户密钥台账 |
| [admin-api-keys-ledger.test.tsx](<admin-api-keys-ledger.test.tsx>) | 台账展示与撤销交互回归 |
| [copy-actions-cell.tsx](<copy-actions-cell.tsx>) | 表格字段的复制操作 |
| [relative-date-cell.tsx](<relative-date-cell.tsx>) | 相对时间与本地日期展示 |
| [remove-team-member-control.tsx](<remove-team-member-control.tsx>) | 成员移除确认与工作区约束提示 |
| [remove-team-member-control.stories.tsx](<remove-team-member-control.stories.tsx>) | 真实弹窗、精确拒绝后重试结果、焦点恢复与受保护成员约束 |
| [use-admin-table-pagination.ts](<use-admin-table-pagination.ts>) | 表格分页和 URL 页码衔接 |
| [zone-purge-missing-alert.tsx](<zone-purge-missing-alert.tsx>) | 跨节点缓存清除配置不足的提示 |
| [api/](<api/README.md>) | 内部管理 API 凭据组件 |
| [api-keys/](<api-keys/README.md>) | 客户密钥撤销确认 |
| [blocked-emails/](<blocked-emails/README.md>) | 邮箱限制列表与编辑 |
| [console/](<console/README.md>) | 主题、语言、账户和外部资源上下文 |
| [oauth-apps/](<oauth-apps/README.md>) | OAuth 客户端表格 |
| [teams/](<teams/README.md>) | 工作区列表、关联区与订阅操作 |
| [users/](<users/README.md>) | 用户列表、身份、访问和凭据详情 |

页面空间合同见 [共享布局](<../_layouts/README.md>)；业务规则跟随相应 application/lib 拥有者。

成员移除确认将同一个本地化状态标签用于可见文字和按钮可访问名称，避免加载图标退出动画干扰名称。原生加载、取消限制、失败保留和成功关闭行为不变；场景保留立即返回 false 后重试 true 的回归及精确名称查询。
