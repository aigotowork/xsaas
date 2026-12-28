# 凭据展示组件

统一 API Key 与 OAuth 已连接应用的列表行、受众和权限披露外观。

密钥管理器与账户已连接应用列表消费凭据容器，已连接应用列表使用客户端核验徽章；字段、文案和操作由调用方提供。

| 路径 | 职责 |
| --- | --- |
| [credential-ledger.tsx](credential-ledger.tsx) | 定义列表和凭据行槽位，组合 scope 披露 |
| [client-verification-badge.tsx](client-verification-badge.tsx) | 用统一标记展示客户端核验状态 |
| [credential-ledger.stories.tsx](credential-ledger.stories.tsx) | 对比核验/未核验客户端、长名称和空授权的真实凭据行 |

继续阅读：[权限披露](../scopes/README.md)；[OAuth 领域](../../../../../saas-server/src/modules/oauth/README.md)。
