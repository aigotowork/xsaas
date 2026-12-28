# Action 完成刷新

通过生成 Action 的 `onSuccess` seam 刷新框架导航缓存。原生命令先完成；HTTP 与 SPA 查询由自己的调用方更新，领域 KV/CDN 清理仍在服务中执行。

| 路径 | 职责 |
| --- | --- |
| [browser.ts](browser.ts) | 账户、管理、账单与 CMS 命令完成后的页面树刷新 |
| [workspaces.ts](workspaces.ts)、[admin-teams.ts](admin-teams.ts) | 客户团队与管理团队操作的完成刷新 |

CMS 删除和 slug 变更可能不再返回旧地址，因此刷新 locale layout；管理和账单命令刷新对应管理子树。此范围比原页面级回调更宽，保留了旧路径失效的效果。框架错误处理由 [contract-action.ts](../contract-action.ts)统一负责。
