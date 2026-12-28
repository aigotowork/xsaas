# 账户 API 与 MCP 设置

展示账户密钥、已连接 OAuth 应用与 Agent 接入指引。

页面并行调用生成的 account Actions，经页面结果适配后分别渲染；密钥与 OAuth 区块可独立显示读取失败反馈，外层 settings 布局提供会话和消息。

| 路径 | 职责 |
| --- | --- |
| [../settings-screens.tsx](../settings-screens.tsx) | 读取并组合账户密钥、应用授权和连接说明 |
| [connected-apps-list.tsx](connected-apps-list.tsx) | 显示 OAuth 应用、权限和核验状态并撤销连接 |
| [_components/](_components/README.md) | MCP 连接说明区块 |

继续阅读：[共享凭据界面](../../api-access/README.md)；[OAuth 服务](../../../../../saas-server/src/modules/oauth/README.md)；[API 设计](../../../../../../docs/api/README.md)。
