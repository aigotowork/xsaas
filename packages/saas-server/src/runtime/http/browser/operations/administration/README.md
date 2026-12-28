# 后台浏览器操作

实现后台管理私有操作，按查询、凭据和管理对象拆分 router，再由 index 合并。

[administration 契约](../../../../../contracts/browser/administration.ts)与域根提供上下文；各子 router 消费账户管理、团队、OAuth、配置及系统能力。

| 路径 | 职责 |
| --- | --- |
| [index.ts](<index.ts>) | 定义所需上下文并合并子 router |
| [credentials/README.md](<credentials/README.md>) | 内部密钥、客户密钥与用户凭据管理 |
| [queries/README.md](<queries/README.md>) | 用户、团队和邮箱拦截列表查询 |
| [blocklist.ts](<blocklist.ts>)、[user-ban.ts](<user-ban.ts>) | 邮箱模式拦截和用户封禁操作 |
| [teams.ts](teams.ts) | 团队管理原生命令 |
| [oauth-apps.ts](<oauth-apps.ts>) | OAuth 应用查询和验证状态管理 |
| [system.ts](<system.ts>)、[configuration.ts](<configuration.ts>) | 系统维护命令与功能覆盖配置 |

界面使用选定应用的 generated/browser/administration.ts；框架刷新位于 Vinext completion，统一传输约束见 [HTTP guidance](../../../AGENTS.md)。
