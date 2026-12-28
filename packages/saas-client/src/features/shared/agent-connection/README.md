# Agent 接入指南

为集成文档、MCP 设置和新密钥交付展示客户端连接步骤与可复制片段。

`ConnectAgentGuide` 消费 `constants/agent-clients` 的客户端声明；图案来自设计系统，高亮来自共享代码高亮能力。

横向滚动片段可通过键盘聚焦，以客户端名称标识代码区域；复制按钮保留独立焦点位置。

| 路径 | 职责 |
| --- | --- |
| [connect-agent-guide.tsx](connect-agent-guide.tsx) | 按 OAuth / API Key 展示客户端说明、端点与片段 |
| [agent-client-logo.tsx](agent-client-logo.tsx) | 把客户端身份映射到设计系统标记 |
| [highlighted-code.tsx](highlighted-code.tsx) | 将高亮语法树渲染为 React 代码节点 |
| [connect-agent-guide.stories.tsx](connect-agent-guide.stories.tsx) | 演示认证方式切换、受控复制、客户端标记与高亮降级 |

继续阅读：[客户端声明](../../../../../../apps/starter/config/constants/agent-clients.ts)；[MCP 设置页面](../../settings/api-mcp/README.md)；[API 与 MCP 设计](../../../../../../docs/api/README.md)。
